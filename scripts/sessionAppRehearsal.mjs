// Opt-in integration rehearsal. Creates ONLY a fresh disposable PostgreSQL 17
// cluster; never accepts a database URL and never runs the project's seed/sync.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import net from 'node:net'
import { performance } from 'node:perf_hooks'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const tooling = process.env.SESSION_DB_TOOLING_ROOT
assert.ok(tooling, 'Set SESSION_DB_TOOLING_ROOT to the isolated embedded-postgres tooling directory')
const rows = Number(process.env.SESSION_FIXTURE_ROWS ?? 19258)
const samples = Number(process.env.SESSION_BENCHMARK_SAMPLES ?? 7)
assert.ok(Number.isInteger(rows) && rows >= 480 && rows <= 50000)
assert.ok(Number.isInteger(samples) && samples >= 3 && samples <= 30)
// Next loads .env files itself. Refuse a checkout with credentials rather than
// allowing a supposedly isolated rehearsal to inherit local deployment flags.
for (const name of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  const exists = await access(join(root, name)).then(() => true, () => false)
  assert.equal(exists, false, `Use a clean worktree without ${name}`)
}
const output = join(root, 'audit/output/session-app-rehearsal')
await mkdir(output, { recursive: true })
await writeFile(join(output,'runtime-metrics.ndjson'),'')
const report = {
  schemaVersion: 1, startedAt: new Date().toISOString(),
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  workingTree: execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim() ? 'modified' : 'clean',
  fixture: { synthetic: true, players: rows, leagues: 5, clubs: 25, potentialEstimates: 0,
    manualEconomicSectionsPerPlayer: 3, marketValuesPerPlayer: 1, nativeFC27States: 0,
    approvedPrivateRuntimeArtifacts: false, schema: 'Prisma plus reviewed public views and manual-economic identity/reference FKs; not all migration constraints/triggers' },
  methodology: { concurrency: 1, warmSamples: samples, cold: 'Next process restarted; PostgreSQL buffer cache remains warm',
    sql: 'pg_stat_statements deltas for runtime reader role only; execution time excludes network and JS projection',
    http: 'Complete SSR response body and required content checked; warm samples sequential, not load; observer CPU includes overlapping work if any' },
  http: [], benchmarks: [], profileBenchmarks: [], browser: { status: 'not requested' }, limitations: [
    'Synthetic data distribution and local database latency do not reproduce Production.',
    'No private FC IQ/PlayStyles/joint-reader artifacts or native FC27 economic states are fabricated.',
    'Candidate volume is the fixture size before filters; JS economic projection is included in HTTP wall time, not measured separately.',
    'No throughput, supported traffic, revenue, RPM or Production readiness claim follows from this rehearsal.',
  ],
}
const temporary = await mkdtemp(join(tmpdir(), 'futscout-session-db-'))
const marker = randomUUID()
let postgres, admin, app, started = false
const children = new Set()
const logs = createWriteStream(join(output, 'process.log'), { flags: 'w' })
const cleanEnv = Object.fromEntries(['PATH', 'HOME', 'LANG', 'LC_ALL', 'TMPDIR', 'SystemRoot'].flatMap(key => process.env[key] ? [[key, process.env[key]]] : []))
const pause = ms => new Promise(r => setTimeout(r, ms))
async function freePort() {
  const server = net.createServer()
  await new Promise((yes, no) => server.once('error', no).listen(0, '127.0.0.1', yes))
  const port = server.address().port
  await new Promise(r => server.close(r))
  return port
}
function launch(args, env) {
  const child = spawn(process.execPath, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
  children.add(child)
  child.stdout.pipe(logs, { end: false }); child.stderr.pipe(logs, { end: false })
  child.once('exit', () => children.delete(child))
  return child
}
async function run(args, env, timeout = 180000) {
  const child = launch(args, env)
  await new Promise((yes, no) => {
    const timer = setTimeout(() => { child.kill('SIGTERM'); no(Error(`Timed out: ${args[0]}`)) }, timeout)
    child.once('error', error => { clearTimeout(timer); no(error) })
    child.once('exit', code => {
      clearTimeout(timer)
      if (code === 0) yes()
      else no(Error(`${args[0]} exited ${code}; see process.log`))
    })
  })
}
async function stopApp() {
  if (!app || app.exitCode !== null || app.signalCode) return
  const child = app
  const stopped = new Promise(r => child.once('exit', r))
  child.kill('SIGTERM')
  const timer = setTimeout(() => child.kill('SIGKILL'), 8000)
  await stopped; clearTimeout(timer)
  app = null
}
const stripScripts = html => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
const cards = html => [...stripScripts(html).matchAll(/<a\b[^>]*class="[^"]*playerCardLink[^"]*"[^>]*>/g)]
  .map(match => match[0].match(/href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&')).filter(Boolean)
async function request(origin, path, expected = 200) {
  const start = performance.now()
  const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(60000) })
  const html = await response.text()
  assert.equal(response.status, expected, `${path}: HTTP ${response.status}`)
  assert.ok(!html.includes('id="__next_error__"'), `${path}: Next error document`)
  assert.ok(!/\$RX\("/.test(html) && !html.includes('data-runtime-error="true"'), `${path}: streamed runtime error is not a successful HTTP 200`)
  const markup = stripScripts(html)
  assert.match(markup, /<h1\b/, `${path}: missing server-rendered heading`)
  assert.doesNotMatch(markup, /NEXT_PUBLIC_GA_MEASUREMENT_ID|googletagmanager\.com\/gtag\/js/)
  return { html, ms: performance.now() - start }
}
const percentile = (values, percentile) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * percentile) - 1]

try {
  const { default: EmbeddedPostgres } = await import(pathToFileURL(join(resolve(tooling), 'node_modules/embedded-postgres/dist/index.js')))
  const pgPort = await freePort()
  const appPort = await freePort()
  const origin = `http://127.0.0.1:${appPort}`
  const password = randomUUID()
  postgres = new EmbeddedPostgres({ databaseDir: join(temporary, 'cluster'), port: pgPort,
    user: 'session_owner', password, persistent: true, createPostgresUser: false, autoRehydrateSymlinks: true,
    postgresFlags: ['-h', '127.0.0.1', '-c', 'unix_socket_directories=', '-c', 'shared_preload_libraries=pg_stat_statements'],
    onLog: line => logs.write(String(line)), onError: line => logs.write(String(line)) })
  await postgres.initialise(); await postgres.start(); started = true
  await postgres.createDatabase('session_fixture')
  admin = postgres.getPgClient('session_fixture'); await admin.connect()
  assert.equal(resolve((await admin.query('SHOW data_directory')).rows[0].data_directory), resolve(temporary, 'cluster'))
  assert.equal((await admin.query('SELECT current_database() AS name')).rows[0].name, 'session_fixture')
  await admin.query(`COMMENT ON DATABASE session_fixture IS '${marker}'`)
  assert.equal((await admin.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0].marker, marker)
  report.postgres = (await admin.query('SHOW server_version')).rows[0].server_version
  assert.match(report.postgres, /^17\./)
  const adminUrl = `postgresql://session_owner:${password}@127.0.0.1:${pgPort}/session_fixture`
  const readerUrl = `postgresql://session_reader:${password}@127.0.0.1:${pgPort}/session_fixture`
  const env = { ...cleanEnv, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1',
    DATABASE_URL: readerUrl, DIRECT_URL: 'postgresql://unused:unused@127.0.0.1:1/unused', SITE_URL: origin,
    FUTSCOUT_FC27_ECONOMICS_ENABLED: '1' }
  console.log('Preparing fresh schema in the owned temporary cluster')
  await run(['node_modules/prisma/build/index.js', 'db', 'push', '--url', adminUrl], { ...env, DIRECT_URL: adminUrl, DATABASE_URL: adminUrl })
  // These identity FKs exist in the reviewed manual-economics migration but
  // are absent from its Prisma relations. Besides integrity, they affect the
  // planner's cardinality estimates for the public view's identity join.
  await admin.query(`ALTER TABLE "AdminEconomicRevision" ADD CONSTRAINT admin_economic_player_identity_fk
      FOREIGN KEY ("playerId","eaId") REFERENCES "Player"(id,"externalId") ON DELETE RESTRICT ON UPDATE RESTRICT;
    ALTER TABLE "AdminEconomicHead" ADD CONSTRAINT session_head_player_fk
      FOREIGN KEY ("playerId") REFERENCES "Player"(id);
    ALTER TABLE "AdminEconomicHead" ADD CONSTRAINT session_head_revision_fk
      FOREIGN KEY ("revisionId") REFERENCES "AdminEconomicRevision"(id);`)
  // Use the reviewed view definitions, not migration scripts (which also contain
  // deployment role/trigger operations). The disposable schema starts empty.
  for (const [file, view] of [
    ['20261106000000_manual_economic_admin', 'AdminEconomicPublic'],
    ['20261124003000_research_economic_optional_club', 'ResearchEconomicPublic'],
  ]) {
    const sql = await readFile(join(root, 'prisma/migrations', file, 'migration.sql'), 'utf8')
    const statement = sql.match(new RegExp(`CREATE (?:OR REPLACE )?VIEW "${view}"[\\s\\S]*?;`))?.[0]
    assert.ok(statement, `Missing view ${view}`)
    await admin.query(statement)
  }
  const schema = await readFile(join(root, 'prisma/schema.prisma'), 'utf8')
  const attributes = [...schema.match(/model PlayerAttributes \{([\s\S]*?)\n\}/)[1].matchAll(/^\s+(\w+)\s+Int\s*$/gm)].map(match => match[1])
  assert.ok(attributes.length >= 30)
  const seed = (await readFile(join(root, 'scripts/sessionSyntheticFixture.sql'), 'utf8'))
    .replaceAll('__ROWS__', String(rows))
    .replace('__ATTRIBUTE_COLUMNS__', attributes.map(name => `"${name}"`).join(','))
    .replace('__ATTRIBUTE_VALUES__', attributes.map(() => '60+(i%31)').join(','))
  await admin.query(seed)
  await admin.query(`CREATE ROLE session_reader LOGIN PASSWORD '${password}';
    GRANT CONNECT ON DATABASE session_fixture TO session_reader;
    GRANT USAGE ON SCHEMA public TO session_reader;
    GRANT SELECT ON ALL TABLES IN SCHEMA public TO session_reader;
    ALTER ROLE session_reader SET default_transaction_read_only=on;
    CREATE EXTENSION pg_stat_statements; ANALYZE;`)
  // A separate pg client using the actual runtime credentials verifies the role,
  // rather than merely checking an admin-side grant declaration.
  const { Client } = await import('pg')
  const check = new Client({ connectionString: readerUrl })
  await check.connect()
  try {
    assert.equal((await check.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on')
    await assert.rejects(check.query('UPDATE "Player" SET name=name WHERE false'), /read.only|permission denied/i)
    assert.equal(Number((await check.query('SELECT count(*) FROM "Player"')).rows[0].count), rows)
    const fixtureIds = Array.from({ length: Math.min(rows, 5000) }, (_, i) => `fixture-player-${String(i + 1).padStart(5, '0')}`)
    report.manualEconomicQueryPlan = (await check.query(`EXPLAIN (FORMAT JSON) SELECT "playerId","section","revision","payload"
      FROM "AdminEconomicPublic" WHERE "playerId"=ANY($1::text[])`, [fixtureIds])).rows[0]['QUERY PLAN']
  } finally { await check.end() }
  report.isolation = { freshCluster: true, loopbackOnly: true, runtimeReadOnlyVerified: true, inheritedDeploymentEnvironment: false }
  await writeFile(join(output, 'query-plan.json'), JSON.stringify(report.manualEconomicQueryPlan, null, 2))
  console.log(`Seeded ${rows} synthetic players; runtime reader verified`)
  report.build = process.argv.includes('--reuse-build') ? 'reused local build; build-time environment not revalidated' : 'fresh next build --webpack with isolated runtime environment'
  if (!process.argv.includes('--reuse-build')) await run(['node_modules/next/dist/bin/next', 'build', '--webpack'], env, 600000)
  async function startApp() {
    app = launch(['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(appPort)], {
      ...env, SESSION_RUNTIME_METRICS: join(output,'runtime-metrics.ndjson'),
      NODE_OPTIONS: '--import ./scripts/sessionRuntimeMetrics.mjs',
    })
    for (let attempt = 0; attempt < 300; attempt++) {
      if (app.exitCode !== null) throw Error('Next exited before readiness')
      // TCP readiness avoids warming a page before the process-cold sample.
      const ready = await new Promise(resolve => {
        const socket = net.connect(appPort, '127.0.0.1')
        socket.once('connect', () => { socket.destroy(); resolve(true) })
        socket.once('error', () => { socket.destroy(); resolve(false) })
      })
      if (ready) return
      await pause(100)
    }
    throw Error('Next startup timed out')
  }
  async function statistics() {
    return (await admin.query(`SELECT coalesce(sum(calls),0)::float8 AS calls,
      coalesce(sum(total_exec_time),0)::float8 AS "executionMs", coalesce(sum(rows),0)::float8 AS rows
      FROM pg_stat_statements WHERE userid=(SELECT oid FROM pg_roles WHERE rolname='session_reader')
      AND dbid=(SELECT oid FROM pg_database WHERE datname=current_database())`)).rows[0]
  }
  async function sample(path, expectedTotal) {
    const before = await statistics()
    const { html, ms } = await request(origin, path)
    const after = await statistics()
    const links = cards(html)
    assert.equal(links.length, 24, `${path}: expected one populated page of cards`)
    if (path.includes('excludeSlug=')) assert.ok(links.every(link => !new URL(link, origin).pathname.endsWith('/fixture-player-00001')), 'Origin player leaked into catalogue')
    const total = stripScripts(html).match(/class="playersResultsSummary"[^>]*>\s*<strong>([\s\S]*?)<\/strong>/)?.[1]
    assert.ok(total, `${path}: missing result count`)
    assert.equal(Number(total.replace(/[^0-9]/g, '')), expectedTotal, `${path}: filter/count mismatch`)
    return { httpMs: ms, resultTotal: expectedTotal, firstProfileHref: links[0], sql: Object.fromEntries(Object.keys(after).map(key => [key, after[key] - before[key]])) }
  }
  const journeysOnly=process.argv.includes('--journeys-only')
  if(journeysOnly){report.benchmarkSkipped='Explicit journey-only rerun; previous measurements preserved separately';await startApp()}
  for (const [name, path, expectedTotal] of (journeysOnly?[]:[
    ['default', '/pt/jogadores', rows],
    ['potential-excludes-origin', '/pt/jogadores?sort=potential-desc&excludeSlug=fixture-player-00001', rows - 1],
    ['real-market-filter', '/pt/jogadores?economicContext=REAL&minValue=1000000&sort=value-asc&excludeSlug=fixture-player-00001', rows - 1],
    ['game-wage-filter', '/pt/jogadores?economicContext=GAME&maxWeeklyWage=10000&sort=wage-asc', Math.floor(rows / 100) * 20 + Math.min(rows % 100, 20)],
  ])) {
    report.activeCase = { name, path }
    await stopApp(); await startApp()
    const cold = await sample(path, expectedTotal)
    console.log(`${name}: process-cold=${cold.httpMs.toFixed(0)}ms; result total=${cold.resultTotal}`)
    const warm = []
    for (let i = 0; i < samples; i++) warm.push(await sample(path, expectedTotal))
    const entry = { name, path, cold, warm,
      warmP50Ms: percentile(warm.map(s => s.httpMs), .5), warmP95Ms: percentile(warm.map(s => s.httpMs), .95) }
    report.benchmarks.push(entry)
    console.log(`${name}: warm p50=${entry.warmP50Ms.toFixed(0)}ms p95=${entry.warmP95Ms.toFixed(0)}ms; SQL calls=${warm[0].sql.calls}`)
  }
  for (const catalog of report.benchmarks.filter(entry => ['real-market-filter', 'game-wage-filter'].includes(entry.name))) {
    const target = new URL(catalog.cold.firstProfileHref, origin)
    if (catalog.name === 'real-market-filter') target.pathname += '/vida-real'
    const path = target.pathname + target.search
    const name = `${catalog.name}-profile`
    report.activeCase = { name, path }
    const expectedName = `Fixture Player ${target.pathname.match(/fixture-player-(\d+)/)[1]}`
    async function profileSample() {
      const before = await statistics()
      const { html, ms } = await request(origin, path)
      assert.ok(stripScripts(html).includes(expectedName), `${path}: missing fixture identity`)
      if (catalog.name === 'game-wage-filter') assert.ok(stripScripts(html).includes('data-growth-event="result_next"'), 'Game profile must finish its contextual neighbour lookup')
      const after = await statistics()
      return { httpMs: ms, sql: Object.fromEntries(Object.keys(after).map(key => [key, after[key] - before[key]])) }
    }
    await stopApp(); await startApp()
    const cold = await profileSample(), warm = []
    for (let i = 0; i < samples; i++) warm.push(await profileSample())
    const entry = { name, path, cold, warm,
      warmP50Ms: percentile(warm.map(s => s.httpMs), .5), warmP95Ms: percentile(warm.map(s => s.httpMs), .95) }
    report.profileBenchmarks.push(entry)
    console.log(`${name}: warm p50=${entry.warmP50Ms.toFixed(0)}ms p95=${entry.warmP95Ms.toFixed(0)}ms; SQL calls=${warm[0].sql.calls}`)
  }
  delete report.activeCase
  for (const locale of ['pt', 'en']) for (const [path, expected] of [
    ['', 200], ['/jogadores?search=Fixture+Player+00001', 200],
    ['/jogadores/fixture-player-00001?catalog=page%3D1', 200],
    ['/jogadores/fixture-player-00001/vida-real', 200],
    ['/comparar?players=fixture-player-00001,fixture-player-00002&catalog=page%3D1', 200],
    ['/favoritos', 200], ['/clubes', 200], ['/clubes/fixture-club-1', 200],
    ['/ligas', 200], ['/ligas/fixture-league-1', 200],
    ['/jogadores/fixture-missing-player', 404],
  ]) {
    const route = `/${locale}${path}`
    const { html, ms } = await request(origin, route, expected)
    assert.match(stripScripts(html), new RegExp(`<html[^>]*lang="${locale === 'pt' ? 'pt-BR' : 'en'}"`))
    if (path.includes('/fixture-player-00001')) assert.ok(stripScripts(html).includes('Fixture Player 00001'), `${route}: missing fixture identity`)
    report.http.push({ route, status: expected, ms })
  }
  if (process.env.SESSION_PLAYWRIGHT_MODULE) {
    report.browser = { status: 'running' }
    const { runSessionAppBrowser } = await import('./sessionAppBrowser.mjs')
    report.browser = await runSessionAppBrowser({ origin, modulePath: process.env.SESSION_PLAYWRIGHT_MODULE, output })
  }
  if (process.env.SESSION_CONNECTION_FAULTS === '1') {
    // Kill only idle connections of the disposable runtime role; no request is
    // replayed. The next independent request must acquire a healthy connection.
    const idle=(await admin.query("SELECT pid FROM pg_stat_activity WHERE usename='session_reader' AND state='idle'")).rows
    for(const {pid} of idle) await admin.query('SELECT pg_terminate_backend($1)',[pid])
    await sample('/pt/jogadores',rows)
    report.idlePoolRecovery={terminated:idle.length,nextRequestComplete:true,retries:0}
    if(process.env.SESSION_PLAYWRIGHT_MODULE){
      const {chromium}=await import(pathToFileURL(process.env.SESSION_PLAYWRIGHT_MODULE))
      const browser=await chromium.launch({headless:true,...(process.env.SESSION_CHROMIUM_EXECUTABLE?{executablePath:process.env.SESSION_CHROMIUM_EXECUTABLE}:{})})
      const page=await browser.newPage()
      try{
       try{
        await admin.query('REVOKE SELECT ON "Player" FROM session_reader')
        const response=await page.goto(origin+'/pt/jogadores',{waitUntil:'domcontentloaded'})
        await page.locator('[data-runtime-error="true"]').waitFor({timeout:30000})
        assert.equal(await page.locator('.playerCard').count(),0)
        report.streamFailure={httpStatus:response.status(),visibleError:true,incompleteCardsRejected:true}
       }finally{await admin.query('GRANT SELECT ON "Player" TO session_reader')}
      await page.getByRole('button',{name:'Tentar novamente',exact:true}).click()
      await page.locator('[data-catalog-state="ready"] .playerCard').nth(23).waitFor({timeout:30000})
      assert.equal(await page.locator('[data-runtime-error="true"]').count(),0)
      report.streamFailure.manualRecovery=true
      }finally{await browser.close()}
    }
  }
  await run(['--import','tsx','--test','tests/production/i18n404.test.ts'],{...env,FUTSCOUT_SSR_TEST_ORIGIN:origin})
  report.ssr404={passed:8,origin:'owned loopback next start',optIn:true}
  report.querySummary = (await admin.query(`SELECT calls,total_exec_time AS "executionMs",rows,left(query,240) AS query
    FROM pg_stat_statements WHERE userid=(SELECT oid FROM pg_roles WHERE rolname='session_reader')
    ORDER BY total_exec_time DESC LIMIT 10`)).rows
  report.result = 'passed'
} catch (error) {
  if (report.browser.status === 'running') report.browser.status = 'failed'
  report.result = 'failed'; report.error = error.stack
  console.error(error.stack); process.exitCode = 1
} finally {
  await stopApp()
  for (const child of children) child.kill('SIGTERM')
  await admin?.end()
  if (started) await postgres.stop()
  assert.ok(temporary.startsWith(join(tmpdir(), 'futscout-session-db-')))
  await rm(temporary, { recursive: true, force: true })
  report.finishedAt = new Date().toISOString()
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n')
  logs.end()
  console.log(`Rehearsal ${report.result}: audit/output/session-app-rehearsal/report.json`)
}
