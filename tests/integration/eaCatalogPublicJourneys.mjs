// Uses only the loopback database populated by eaCatalogReleaseRehearsal.mts.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from 'pg'

const directory = path.resolve(process.argv[2] ?? '')
if (process.argv.length !== 3) throw Error('REHEARSAL_ARTIFACT_DIRECTORY_REQUIRED')
const file = path.join(directory, 'catalog.json')
const bytes = await readFile(file)
const selection = JSON.parse(bytes)
const data = Object.entries(selection.players)
const [historical] = data.find(([, row]) => !row.available && row.position && row.overall) ?? []
const [active, activeRow] = data.find(([, row]) => row.available && row.club && row.potential >= 90) ?? []
assert(historical && active && activeRow.club)
const url = 'postgresql://ea_catalog_rehearsal@127.0.0.1:55441/fc27_test?sslmode=disable'
const db = new Client({ connectionString: url })
await db.connect()
try {
  const result = await db.query("SELECT current_setting('data_directory') AS dir,current_user AS role,host(inet_server_addr()) AS host")
  assert.equal(path.resolve(result.rows[0].dir), path.join(directory, 'isolated-pg', 'data'))
  assert.equal(result.rows[0].role, 'ea_catalog_rehearsal')
  assert.equal(result.rows[0].host, '127.0.0.1')
} finally { await db.end() }
const origin = 'http://127.0.0.1:55442'
const env = {
  NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', DATABASE_URL: url, DIRECT_URL: url,
  SITE_URL: origin, FUTSCOUT_EA_CATALOG_FILE: file,
  FUTSCOUT_EA_CATALOG_SHA256: createHash('sha256').update(bytes).digest('hex'),
  FUTSCOUT_FCIQ_ENABLED: '1', FUTSCOUT_FCIQ_EVIDENCE_CONTEXT_CONFIRMED: '1',
}
for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE']) if (process.env[key]) env[key] = process.env[key]
const server = spawn(process.execPath, [path.resolve('node_modules/next/dist/bin/next'), 'start', '--hostname', '127.0.0.1', '--port', '55442'], {
  env, cwd: process.cwd(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
})
let serverLog = ''
for (const stream of [server.stdout, server.stderr]) stream.on('data', part => { serverLog = (serverLog + part).slice(-12000) })
const journeys = []
const removeLabel = { pt: 'Não está mais no EA FC 27', en: 'No longer available in EA FC 27' }
let browser
let socket
let nextId = 0
const send = (method, params = {}) => {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.removeEventListener('message', listen); reject(Error(method + ' timed out')) }, 10000)
    function listen(event) {
      const message = JSON.parse(event.data)
      if (message.id !== id) return
      clearTimeout(timer)
      socket.removeEventListener('message', listen)
      if (message.error) reject(Error(message.error.message)); else resolve(message.result)
    }
    socket.addEventListener('message', listen)
    socket.send(JSON.stringify({ id, method, params }))
  })
}
async function browserFavorites() {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'futscout-catalog-browser-'))
  const executable = process.env.FUTSCOUT_REHEARSAL_BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  browser = spawn(executable, [
    '--headless', '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--user-data-dir=' + profile,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank'
  ], { windowsHide: true, stdio: 'ignore' })
  let ws
  for (let i = 0; i < 50 && !ws; i++) {
    try {
      const [port] = (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).trim().split(/\r?\n/)
      const tabs = await (await fetch(`http://127.0.0.1:${Number(port)}/json/list`)).json()
      ws = tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl
    } catch { /* starting */ }
    if (!ws) await new Promise(resolve => setTimeout(resolve, 200))
  }
  assert(/^ws:\/\/127\.0\.0\.1:\d+\//.test(ws ?? ''), 'Local headless browser required')
  socket = new WebSocket(ws)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  const favoritesKey = /export const FAVORITES_KEY = "([^"]+)"/.exec(await readFile('lib/playerSelections.ts', 'utf8'))?.[1]
  assert(favoritesKey)
  for (const locale of ['pt', 'en']) {
    const start = performance.now()
    await send('Page.navigate', { url: `${origin}/${locale}/jogadores/local-${historical}` })
    const saved = JSON.stringify(['local-' + historical])
    let written = false
    for (let i = 0; i < 40 && !written; i++) {
      const { result } = await send('Runtime.evaluate', { expression: `location.origin === ${JSON.stringify(origin)} && (localStorage.setItem(${JSON.stringify(favoritesKey)}, ${JSON.stringify(saved)}), localStorage.getItem(${JSON.stringify(favoritesKey)}) === ${JSON.stringify(saved)})`, returnByValue: true })
      written = result.value === true
      if (!written) await new Promise(resolve => setTimeout(resolve, 200))
    }
    assert(written, 'Favorites fixture did not initialize on the local origin')
    await send('Page.navigate', { url: `${origin}/${locale}/favoritos?players=local-${historical}` })
    let text = ''
    for (let i = 0; i < 60 && !text.includes(removeLabel[locale]); i++) {
      const { result } = await send('Runtime.evaluate', { expression: 'document.body?.innerText ?? ""', returnByValue: true })
      text = result.value ?? ''
      if (!text.includes(removeLabel[locale])) await new Promise(resolve => setTimeout(resolve, 250))
    }
    assert(text.includes(removeLabel[locale]), `${locale}/favorites browser: ${text.slice(0, 300)}`)
    journeys.push({ locale, key: 'favorites', status: 200, milliseconds: Math.round(performance.now() - start), renderer: 'headless browser with local storage' })
  }
}
try {
  let launched = false
  for (let i = 0; i < 40 && !launched && server.exitCode === null; i++) {
    try { launched = (await fetch(origin + '/robots.txt', { signal: AbortSignal.timeout(1500) })).ok } catch { /* starting */ }
    if (!launched) await new Promise(resolve => setTimeout(resolve, 250))
  }
  assert(launched, serverLog)
  for (const locale of ['pt', 'en']) {
    const paths = [
      ['historical', `/jogadores/local-${historical}`, removeLabel[locale]],
      ['active', `/jogadores/local-${active}`, `Test ${active}`],
      ['real', `/jogadores/local-${historical}/vida-real`, `Test ${historical}`],
      ['catalogue', `/jogadores?minPotential=90&search=Test%20${active}`, `local-${active}`],
      ['comparisons', `/comparar?players=local-${historical},local-${active}`, removeLabel[locale]],
      ['club', `/clubes/local-${activeRow.club.eaId}?tab=squad&search=Test%20${active}`, `local-${active}`],
    ]
    for (const [key, route, expected] of paths) {
      const start = performance.now()
      const response = await fetch(origin + '/' + locale + route, { signal: AbortSignal.timeout(35000), redirect: 'manual' })
        .catch(error => { throw Error(`${locale}/${key} ${error.message}\n${serverLog}`) })
      const html = await response.text()
      assert.equal(response.status, 200, `${locale}/${key} ${serverLog}`)
      assert(html.includes(expected), `${locale}/${key} missing ${expected} ${serverLog}`)
      assert(!html.includes('Application error'), `${locale}/${key} render error ${serverLog}`)
      if (key === 'real' || key === 'active') assert(!html.includes(removeLabel[locale]), `${locale}/${key} displays historical warning`)
      journeys.push({ locale, key, status: response.status, milliseconds: Math.round(performance.now() - start) })
    }
  }
  await browserFavorites()
  const report = { status: 'PASS', journeys, artifactSha256: env.FUTSCOUT_EA_CATALOG_SHA256, target: 'isolated loopback', productionWrites: 0 }
  await writeFile(path.join(directory, 'public-journeys-receipt.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} finally { socket?.close(); browser?.kill(); server.kill() }
