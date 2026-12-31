import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildComparisonFixture, comparisonFixturePlayers, fixtureComparisonIdentity } from './comparisonBrowserFixture.mjs'

const tooling = process.env.PROFILE_PLAYWRIGHT_MODULE
const assets = tooling ? buildComparisonFixture(pathToFileURL(tooling).href) : null
const normalize = value => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const key = 'futscout:comparison:v1'
async function withFixture(locale, width, context, run) {
  assert.ok(tooling, 'Explicit browser tooling required')
  const bundle = await assets, requests = [], errors = []
  let slowFinished = false
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://fixture.invalid')
    if (url.pathname === '/api/comparison/players') {
      const q = url.searchParams.get('q') ?? '', mode = url.searchParams.get('context'), selected = url.searchParams.get('players')
      requests.push({ q, selected, context: mode })
      response.setHeader('Content-Type', 'application/json')
      if (q === 'error') { response.writeHead(503); response.end('{"error":"COMPARISON_SEARCH_UNAVAILABLE"}'); return }
      const rows = selected !== null ? selected.split(',').flatMap(slug => comparisonFixturePlayers.find(player => player.slug === slug) ?? [])
        : q === 'slow' ? [comparisonFixturePlayers.find(player => player.slug === 'defender')]
        : comparisonFixturePlayers.filter(player => normalize(player.name).includes(normalize(q)))
      const page = Number(url.searchParams.get('page') ?? '1'), send = () => response.end(JSON.stringify({ players: (selected !== null ? rows.slice(0, 2) : rows.slice((page - 1) * 12, page * 12)).map(player => fixtureComparisonIdentity(player, mode)), page, totalPages: Math.max(1, Math.ceil(rows.length / 12)) }))
      if (q === 'slow') setTimeout(() => { send(); slowFinished = true }, 700)
      else send()
      return
    }
    if (url.pathname === '/api/search/suggestions') {
      response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify({ query: url.searchParams.get('q'), items: [], revision: null })); return
    }
    if (url.pathname.endsWith('.svg')) { response.setHeader('Content-Type', 'image/svg+xml'); response.end('<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72"><circle cx="36" cy="36" r="30" fill="#83d6ae"/></svg>'); return }
    const kind = url.pathname === '/fixture.js' ? 'script' : url.pathname === '/fixture.css' ? 'css' : 'html'
    response.setHeader('Content-Type', { script: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8' }[kind]); response.end(bundle[kind])
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  const origin = `http://127.0.0.1:${server.address().port}`, { chromium } = await import(pathToFileURL(tooling).href)
  let browser
  try {
    browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true })
    const page = await browser.newPage({ viewport: { width, height: 1000 } })
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(mode => {
      if (!localStorage.getItem('futscout:workspace:v2')) localStorage.setItem('futscout:workspace:v2', JSON.stringify({ context: mode, lists: [{ id: 'saved', name: 'Saved list', players: ['defender'] }] }))
      if (!localStorage.getItem('futscout:favorites:v1')) localStorage.setItem('futscout:favorites:v1', '["keeper-one"]')
      if (!localStorage.getItem('futscout:dislikes:v1')) localStorage.setItem('futscout:dislikes:v1', '["keeper-two"]')
    }, context)
    const selection = () => page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey) ?? '[]'), key)
    await run({ page, origin, selection, requests, slowDone: () => slowFinished })
    assert.deepEqual(errors, [])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(await page.evaluate(() => ({ favorites: JSON.parse(localStorage.getItem('futscout:favorites:v1')), dislikes: JSON.parse(localStorage.getItem('futscout:dislikes:v1')) })),
      { favorites: ['keeper-one'], dislikes: ['keeper-two'] })
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('futscout:workspace:v2')).lists), [{ id: 'saved', name: 'Saved list', players: ['defender'] }])
  } finally { await browser?.close(); server.closeAllConnections(); await new Promise(done => server.close(done)) }
}

for (const locale of ['pt', 'en']) for (const width of [390, 768, 1280]) for (const context of ['GAME', 'REAL']) test(`comparison ${locale}/${context}/${width}: catalog to complete comparison and persistent shared URL`, { timeout: 90000 }, async () => {
  await withFixture(locale, width, context, async ({ page, origin, selection }) => {
    const pt = locale === 'pt', tray = page.getByRole('complementary', { name: pt ? 'Comparação de jogadores' : 'Player comparison' })
    await page.goto(`${origin}/${locale}/jogadores?membershipContext=${context}`)
    for (const [query, slug, name] of [['Haaland', 'haaland', 'Erling Haaland'], ['Mbappé', 'mbappe', 'Kylian Mbappé']]) {
      await page.locator('#player-search').fill(query)
      await page.getByRole('button', { name: pt ? 'Buscar jogadores' : 'Search players', exact: true }).click()
      const card = page.locator('[data-profile-card]').filter({ has: page.getByRole('heading', { name, exact: true }) })
      await card.locator('.playerActionButtons > button').nth(1).click()
      await tray.getByText(name, { exact: true }).waitFor()
      assert.ok((await selection()).includes(slug))
      if (slug === 'haaland') {
        assert.equal(await tray.getByRole('button', { name: pt ? 'Comparar agora' : 'Compare now', exact: true }).isDisabled(), true)
        assert.match(await tray.innerText(), /1\/2/)
      }
    }
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    assert.match(await page.locator('.siteNavCompareLink').innerText(), /\(2\)/)
    await tray.getByRole('button', { name: pt ? 'Minimizar' : 'Minimize', exact: true }).click()
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await tray.getByRole('link', { name: pt ? 'Comparar agora' : 'Compare now', exact: true }).waitFor()
    await tray.getByRole('button', { name: pt ? 'Expandir' : 'Expand', exact: true }).click()
    await tray.getByRole('link', { name: pt ? 'Comparar agora' : 'Compare now', exact: true }).click()
    await page.waitForURL(url => url.pathname === `/${locale}/comparar`)
    await page.locator('#comparison-results .comparisonTable').first().waitFor()
    assert.equal(await tray.count(), 0, 'the global tray is not duplicated on the comparison page')
    const table = page.locator('#comparison-results .comparisonTable').first()
    assert.match(await table.locator('thead').innerText(), /Erling Haaland[\s\S]*Kylian Mbappé/)
    assert.equal(new URL(page.url()).searchParams.get('context'), context)
    const shared = page.url()
    await page.reload(); await table.waitFor(); assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await page.goto(shared); await table.waitFor()
    for (const area of ['clubes', 'ligas', 'favoritos', 'historico']) {
      await page.getByRole('navigation', { name: 'Fixture navigation' }).getByRole('link', { name: area, exact: true }).click()
      await tray.waitFor(); assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    }
    const controls = page.getByRole('navigation', { name: pt ? 'Navegação da página' : 'Page navigation' })
    await controls.getByRole('button', { name: pt ? 'Voltar' : 'Back', exact: true }).click()
    await page.waitForURL(url => url.pathname === `/${locale}/favoritos`)
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await controls.getByRole('link', { name: pt ? 'Início' : 'Home', exact: true }).click()
    await page.waitForURL(url => url.pathname === `/${locale}`)
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await tray.getByRole('link', { name: pt ? 'Comparar agora' : 'Compare now', exact: true }).click(); await table.waitFor()
    const other = context === 'GAME' ? 'REAL' : 'GAME'
    await page.getByRole('navigation', { name: 'Comparison context' }).getByRole('link', { name: other === 'GAME' ? 'EA FC 27' : pt ? 'Vida real' : 'Real life', exact: true }).click()
    await page.waitForURL(url => url.searchParams.get('context') === other)
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    assert.equal(await page.locator('.comparisonRadarGrid').count(), other === 'GAME' ? 1 : 0)
    assert.match(await table.locator('thead').innerText(), other === 'REAL' ? /Real Club/ : /Game Club/)
    await mkdir(resolve('audit/output/comparison-flow'), { recursive: true })
    await page.screenshot({ path: resolve(`audit/output/comparison-flow/after-${locale}-${other}-${width}.png`), fullPage: true })
  })
})

test('comparison picker: explicit swaps, duplicate prevention, goalkeeper/mixed results, errors, cancellation and isolated removal', { timeout: 90000 }, async () => {
  await withFixture('pt', 390, 'GAME', async ({ page, origin, selection, requests, slowDone }) => {
    await page.goto(origin + '/pt/comparar?players=haaland,mbappe&context=GAME')
    const first = page.getByRole('region', { name: 'Primeiro jogador', exact: true }), second = page.getByRole('region', { name: 'Segundo jogador', exact: true })
    await first.getByText('Erling Haaland', { exact: true }).waitFor()
    // A revision must fetch current identities rather than re-admit old SSR seeds.
    const refreshed = page.waitForResponse(response => {
      const url = new URL(response.url())
      return url.pathname === '/api/comparison/players' && url.searchParams.get('players') === 'haaland,mbappe'
    })
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('futscout:catalog-revision')))
    assert.equal((await refreshed).status(), 200)
    const search = page.locator('#comparison-search'), results = page.getByRole('list', { name: 'Resultados da busca' })
    await first.getByRole('button', { name: 'Trocar jogador', exact: true }).click()
    await search.fill('Haaland')
    const duplicate = results.getByRole('button', { name: /Erling Haaland/ }); await duplicate.waitFor()
    assert.equal(await duplicate.isDisabled(), true); assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await search.fill('nothing-matches'); await page.getByText('Nenhum jogador encontrado.', { exact: true }).waitFor()
    await search.fill('error'); await page.getByRole('alert').waitFor()
    await search.fill('slow'); await page.waitForRequest(request => new URL(request.url()).searchParams.get('q') === 'slow')
    await search.fill('Keeper One'); await results.getByRole('button', { name: /Keeper One/ }).waitFor()
    await results.getByRole('button', { name: /Keeper One/ }).click()
    await first.getByText('Keeper One', { exact: true }).waitFor()
    assert.deepEqual(await selection(), ['keeper-one', 'mbappe'])
    assert.equal(await search.count(), 0); assert.equal(await page.getByText('Nenhum jogador encontrado.', { exact: true }).count(), 0)
    assert.ok(requests.some(row => row.q === 'slow'))
    while (!slowDone()) await new Promise(done => setTimeout(done, 20))
    assert.deepEqual(await selection(), ['keeper-one', 'mbappe'])
    await second.getByRole('button', { name: 'Trocar jogador', exact: true }).click(); await search.fill('Keeper Two')
    await results.getByRole('button', { name: /Keeper Two/ }).click(); await second.getByText('Keeper Two', { exact: true }).waitFor()
    assert.deepEqual(await selection(), ['keeper-one', 'keeper-two'])
    assert.match(await page.locator('#comparison-results').innerText(), /Reflexos/)
    await second.getByRole('button', { name: 'Trocar jogador', exact: true }).click(); await search.fill('Defender')
    await results.getByRole('button', { name: /Defender Fixture/ }).click(); await second.getByText('Defender Fixture', { exact: true }).waitFor()
    assert.deepEqual(await selection(), ['keeper-one', 'defender'])
    assert.equal(await page.locator('.comparisonRadarGrid svg').count(), 2, 'mixed positions preserve both radar groups')
    await first.getByRole('button', { name: 'Remover Keeper One', exact: true }).click()
    await page.waitForURL(url => url.searchParams.get('players') === 'defender')
    assert.deepEqual(await selection(), ['defender'])
    await page.getByRole('button', { name: 'Limpar comparação', exact: true }).click()
    await page.waitForURL(url => url.searchParams.get('players') === '')
    assert.deepEqual(await selection(), [])
    await first.getByRole('button', { name: 'Selecionar jogador', exact: true }).click(); await search.fill('Result')
    await results.getByRole('button').first().waitFor()
    assert.equal(await results.evaluate(element => element.scrollHeight > element.clientHeight), true)
    await page.getByRole('button', { name: 'Fechar busca', exact: true }).click()
    await first.getByRole('button', { name: 'Selecionar jogador', exact: true }).click(); await search.fill('Haaland')
    await results.getByRole('button', { name: /Erling Haaland/ }).waitFor(); await search.press('Tab'); await page.keyboard.press('Enter')
    await first.getByText('Erling Haaland', { exact: true }).waitFor()
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-comparison-slot') === '1')
    await page.keyboard.press('Enter'); await search.fill('Mbappe')
    await results.getByRole('button', { name: /Kylian Mbappé/ }).waitFor(); await search.press('Tab'); await page.keyboard.press('Enter')
    await second.getByText('Kylian Mbappé', { exact: true }).waitFor()
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-compare-now'))
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    assert.equal(await page.getByText('Nenhum jogador encontrado.', { exact: true }).count(), 0)
    await page.locator('.comparisonActionGrid').getByRole('button', { name: 'Remover Erling Haaland da comparação', exact: true }).click()
    await page.waitForURL(url => url.searchParams.get('players') === 'mbappe')
    assert.deepEqual(await selection(), ['mbappe'])
    assert.equal(await page.locator('#comparison-results').count(), 0, 'shared actions cannot leave stale results visible')
    assert.match(await page.locator('.siteNavCompareLink').innerText(), /\(1\)/)
  })
})

test('shared URL wins over a stored pair; global tray removal and clear preserve other collections', { timeout: 60000 }, async () => {
  await withFixture('en', 768, 'REAL', async ({ page, origin, selection }) => {
    await page.addInitScript(storageKey => localStorage.setItem(storageKey, '["keeper-one","keeper-two"]'), key)
    await page.goto(origin + '/en/comparar?players=haaland,mbappe&context=REAL')
    await page.locator('#comparison-results .comparisonTable').first().waitFor()
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await page.getByRole('navigation', { name: 'Fixture navigation' }).getByRole('link', { name: 'clubes', exact: true }).click()
    const tray = page.getByRole('complementary', { name: 'Player comparison' })
    await tray.getByRole('button', { name: 'Remove Erling Haaland', exact: true }).click()
    assert.deepEqual(await selection(), ['mbappe'])
    assert.equal(await tray.getByRole('button', { name: 'Compare now', exact: true }).isDisabled(), true)
    await tray.getByRole('button', { name: 'Clear', exact: true }).click()
    assert.deepEqual(await selection(), [])
    assert.equal(await tray.count(), 0)
    assert.doesNotMatch(await page.locator('.siteNavCompareLink').innerText(), /\(\d\)/)
  })
})

test('a delayed catalogue navigation cannot discard the next search or the first comparison selection', { timeout: 60000 }, async () => {
  await withFixture('pt', 1280, 'GAME', async ({ page, origin, selection }) => {
    await page.goto(origin + '/pt/jogadores?membershipContext=GAME')
    await page.evaluate(() => { window.__comparisonNavigationDelay = 2500 })
    const input = page.locator('#player-search'), submit = page.getByRole('button', { name: 'Buscar jogadores', exact: true })
    await input.fill('Haaland'); await submit.click()
    await page.waitForFunction(() => document.querySelector('.playerSearchForm')?.getAttribute('aria-busy') === 'true')
    assert.equal(await input.isEditable(), false, 'The query cannot accept a draft that the pending route will replace')
    assert.equal(await page.locator('.playerSearchForm').evaluate(form => new FormData(form).get('search')), 'Haaland', 'Pending controls must retain the query in submissions and context changes')
    const first = page.locator('[data-profile-card]').filter({ has: page.getByRole('heading', { name: 'Erling Haaland', exact: true }) })
    await first.locator('.playerActionButtons > button').nth(1).click()
    const tray = page.getByRole('complementary', { name: 'Comparação de jogadores' })
    await tray.getByText('Erling Haaland', { exact: true }).waitFor()
    assert.deepEqual(await selection(), ['haaland'])
    await input.fill('Mbappe')
    await page.waitForURL(url => url.searchParams.get('search') === 'Haaland')
    assert.equal(await input.inputValue(), 'Mbappe', 'The queued second search survives the first server navigation')
    await page.evaluate(() => { window.__comparisonNavigationDelay = 0 })
    await submit.click(); await page.waitForURL(url => url.searchParams.get('search') === 'Mbappe')
    const second = page.locator('[data-profile-card]').filter({ has: page.getByRole('heading', { name: 'Kylian Mbappé', exact: true }) })
    await second.locator('.playerActionButtons > button').nth(1).click()
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
    await tray.getByRole('link', { name: 'Comparar agora', exact: true }).click()
    await page.locator('#comparison-results .comparisonPanel > table.comparisonTable').waitFor()
    assert.deepEqual(await selection(), ['haaland', 'mbappe'])
  })
})
