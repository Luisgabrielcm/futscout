import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'
import { buildGrowthFixture } from './growthBrowserFixture.mjs'

const toolingModule = process.env.PROFILE_PLAYWRIGHT_MODULE
const fixture = toolingModule ? buildGrowthFixture(pathToFileURL(toolingModule).href) : null
const choices = {
  pt: { clear: 'Limpar histórico', preferences: 'Preferências de medição', accept: 'Permitir medição', decline: 'Recusar medição' },
  en: { clear: 'Clear history', preferences: 'Measurement preferences', accept: 'Allow measurement', decline: 'Decline measurement' },
}

async function withBrowser(viewport, run) {
  assert.ok(toolingModule, 'Explicit isolated Playwright/React/esbuild tooling required')
  const assets = await fixture
  const { chromium } = await import(pathToFileURL(toolingModule).href)
  const server = createServer((req, res) => {
    const kind = req.url === '/fixture.js' ? 'script' : req.url === '/fixture.css' ? 'css' : 'html'
    res.setHeader('Content-Type', { script: 'text/javascript', css: 'text/css', html: 'text/html; charset=utf-8' }[kind])
    res.end(assets[kind])
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  let browser
  try {
    browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true })
    const context = await browser.newContext({ viewport })
    const requests = []
    const errors = []
    await context.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin === origin) return route.continue()
      requests.push(url.href)
      // All Google traffic is intercepted locally, never sent to the vendor.
      if (url.origin === 'https://www.googletagmanager.com' && url.pathname === '/gtag/js')
        return route.fulfill({ contentType: 'text/javascript', body: 'window.__mockTagLoaded=true;' })
      return route.abort()
    })
    const page = await context.newPage()
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
    await run({ page, context, origin, requests })
    assert.deepEqual(errors, [], 'No React/runtime errors during the journey')
    assert.ok(requests.every(url => url.startsWith('https://www.googletagmanager.com/gtag/js?')), 'Unexpected external request')
  } finally {
    await browser?.close()
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
}
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const navigate = (page, name) => page.getByRole('navigation', { name: 'Test navigation' }).getByRole('link', { name, exact: true }).click()
const commands = page => page.evaluate(() => (window.dataLayer || []).map(command => Array.from(command)))
async function waitViews(page, count) {
  await page.waitForFunction(expected => (window.dataLayer || []).filter(command => command[1] === 'page_view').length === expected, count)
  await settle(page)
  assert.equal((await commands(page)).filter(command => command[1] === 'page_view').length, count)
}

for (const locale of ['pt', 'en']) for (const width of [390, 1280]) {
  test(`browser ${locale} ${width}px: discovery, recent history and selections`, { timeout: 60000 }, async () => {
    await withBrowser({ width, height: 900 }, async ({ page, origin, requests }) => {
      await page.goto(`${origin}/${locale}/jogadores/fixture-a?measurement=off`)
      await page.getByRole('heading', { name: 'Fixture A', exact: true }).waitFor()
      assert.equal(await page.locator('.measurementPreferences').count(), 0, 'No measurement ID means no consent UI')
      await navigate(page, 'Fixture B')
      await page.locator('.recentPlayers a').waitFor()
      assert.deepEqual(await page.locator('.recentPlayers a').allTextContents(), ['Fixture A'])
      await page.locator('.playerActionButtons button').nth(0).click()
      assert.equal(await page.locator('.playerActionButtons button').nth(0).getAttribute('aria-pressed'), 'true')
      await page.locator('.playerActionButtons button').nth(1).click()
      await page.locator('.recentPlayers a').click()
      await page.getByRole('heading', { name: 'Fixture A', exact: true }).waitFor()
      await page.locator('.playerActionButtons button').nth(1).click()
      const comparison = new URL(await page.locator('[data-growth-event="compare_open"]').getAttribute('href'), origin)
      assert.equal(comparison.pathname, `/${locale}/comparar`)
      assert.equal(comparison.searchParams.get('players'), 'fixture-b,fixture-a')
      const youth = new URL(await page.locator('[data-growth-event="discovery_youth"]').getAttribute('href'), origin)
      assert.equal(youth.pathname, `/${locale}/jogadores`)
      assert.equal(youth.searchParams.get('position'), 'MC')
      assert.equal(youth.searchParams.get('maxAge'), '21')
      await page.reload()
      await page.locator('.recentPlayers a').waitFor()
      assert.deepEqual(await page.locator('.recentPlayers a').allTextContents(), ['Fixture B'])
      assert.equal(await page.evaluate(() => JSON.parse(sessionStorage.getItem('futscout:recent-players:v1')).length), 2)
      await page.getByRole('button', { name: choices[locale].clear }).click()
      await page.locator('.recentPlayers').waitFor({ state: 'hidden' })
      assert.equal(await page.evaluate(() => sessionStorage.getItem('futscout:recent-players:v1')), '[]')
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow')
      assert.deepEqual(requests, [])
    })
  })
}

for (const locale of ['pt', 'en']) for (const width of [390, 1280]) {
  test(`catalogue continuity ${locale} ${width}px: delayed cards, comparison and filtered return`, { timeout: 60000 }, async () => {
    await withBrowser({ width, height: 900 }, async ({ page, context, origin, requests }) => {
      await context.addInitScript(() => {
        sessionStorage.setItem('futscout:catalog-return:v1', JSON.stringify({
          query: 'position=MC&page=3', slug: 'fixture-a', y: 900, at: Date.now(),
        }))
      })
      await page.goto(`${origin}/${locale}/jogadores?position=MC&page=3&measurement=off&continuity_delay=1`)
      await page.locator('[data-catalog-loading]').waitFor()
      await settle(page)
      assert.equal(await page.locator('[data-last-viewed]').count(), 0)
      await page.locator('[data-player-slug="fixture-a"][data-last-viewed="true"]').waitFor()
      assert.equal(await page.evaluate(() => window.scrollY), 900)
      for (const slug of ['fixture-a', 'fixture-b']) {
        await page.locator(`[data-player-slug="${slug}"] .playerActionButtons button`).nth(1).click()
      }
      const dockLink = page.locator('.comparisonDock a')
      const target = new URL(await dockLink.getAttribute('href'), origin)
      assert.equal(target.searchParams.get('catalog'), 'position=MC&page=3')
      await dockLink.click()
      await page.locator('.comparisonSelection').waitFor()
      const selectionLinks = page.locator('.comparisonSelection a')
      assert.equal(new URL(await selectionLinks.nth(0).getAttribute('href'), origin).searchParams.get('catalog'), 'position=MC&page=3')
      await page.locator('.comparisonSelection button').nth(0).click()
      await page.waitForFunction(() => new URLSearchParams(location.search).get('players') === 'fixture-b')
      assert.equal(new URL(page.url()).searchParams.get('catalog'), 'position=MC&page=3')
      await selectionLinks.nth(1).click()
      await page.locator('[data-catalog-ready]').waitFor()
      assert.equal(new URL(page.url()).searchParams.get('position'), 'MC')
      assert.equal(new URL(page.url()).searchParams.get('page'), '3')
      assert.deepEqual(requests, [])
    })
  })
}

test('browser: blocked storage keeps history usable and consent defaults closed', { timeout: 60000 }, async () => {
  await withBrowser({ width: 390, height: 900 }, async ({ page, context, origin, requests }) => {
    await context.addInitScript(() => {
      for (const key of ['localStorage', 'sessionStorage']) Object.defineProperty(window, key, { get() { throw new Error('Storage blocked for fixture') } })
    })
    await page.goto(`${origin}/pt/jogadores/fixture-a`)
    await page.getByRole('button', { name: choices.pt.decline }).waitFor()
    await navigate(page, 'Fixture B')
    await page.locator('.recentPlayers a').waitFor()
    assert.deepEqual(await page.locator('.recentPlayers a').allTextContents(), ['Fixture A'])
    await page.getByRole('button', { name: choices.pt.clear }).click()
    await page.locator('.recentPlayers').waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: choices.pt.decline }).click()
    await page.locator('.measurementChoice').waitFor({ state: 'hidden' })
    assert.deepEqual(await commands(page), [])
    assert.deepEqual(requests, [])
  })
})

test('browser: consent, route views, action events and revocation use real React effects', { timeout: 60000 }, async () => {
  await withBrowser({ width: 390, height: 900 }, async ({ page, origin, requests }) => {
    await page.goto(`${origin}/pt/jogadores/fixture-a?search=PRIVATE_SEARCH&catalog=PRIVATE_SELECTION`)
    await page.getByRole('button', { name: choices.pt.decline }).click()
    await page.reload()
    await page.getByRole('button', { name: choices.pt.preferences }).waitFor()
    assert.deepEqual(requests, [])
    await page.getByRole('button', { name: choices.pt.preferences }).click()
    await page.getByRole('button', { name: choices.pt.accept }).click()
    await waitViews(page, 1)
    assert.equal(requests.length, 1)
    await page.locator('[data-growth-event="discovery_youth"]').click()
    await waitViews(page, 2)
    assert.equal(new URL(page.url()).searchParams.get('maxAge'), '21')
    assert.equal((await commands(page)).filter(command => command[1] === 'discovery_youth').length, 1)
    await page.goBack()
    await waitViews(page, 3)
    await page.locator('.playerActionButtons button').nth(0).click()
    await settle(page)
    assert.equal((await commands(page)).filter(command => command[1] === 'favorite_add').length, 1)
    assert.equal((await commands(page)).filter(command => command[1] === 'page_view').length, 3)
    assert.doesNotMatch(JSON.stringify(await commands(page)), /PRIVATE_SEARCH|PRIVATE_SELECTION/)
    await page.evaluate(() => { document.cookie = 'futscout_ga=fixture;path=/'; document.cookie = 'futscout_ga_TEST=fixture;path=/' })
    await page.getByRole('button', { name: choices.pt.preferences }).click()
    await page.getByRole('button', { name: choices.pt.decline }).click()
    await page.waitForFunction(() => window['ga-disable-G-TEST12345A'] === true)
    assert.doesNotMatch(await page.evaluate(() => document.cookie), /futscout_ga/)
    const before = (await commands(page)).length
    await navigate(page, 'Fixture B')
    await settle(page)
    assert.equal((await commands(page)).length, before, 'Revoked consent must block subsequent views/actions')
    assert.equal(requests.length, 1)
  })
})

for (const locale of ['pt', 'en']) for (const width of [390, 1280]) {
  test(`session exploration ${locale} ${width}px: goals and comparison dock`, { timeout: 60000 }, async () => {
    await withBrowser({ width, height: 900 }, async ({ page, origin, requests }) => {
      await page.goto(`${origin}/${locale}/jogadores/fixture-a?measurement=off`)
      await page.locator('.playerActionButtons button').nth(1).click()
      await page.locator('.comparisonDock').waitFor()
      assert.equal(await page.locator('.comparisonDock strong').textContent(), '1/2')
      await navigate(page, 'Fixture B')
      await page.locator('.playerActionButtons button').nth(1).click()
      assert.equal(await page.locator('.comparisonDock strong').textContent(), '2/2')
      const compare = page.locator('.comparisonDock a')
      assert.match(await compare.getAttribute('href'), /players=fixture-a,fixture-b/)
      await page.locator('.comparisonDock button').nth(0).click()
      assert.equal(await page.locator('.comparisonDock strong').textContent(), '1/2')
      assert.equal(await page.locator('.explorationGoals form').count(), 4)
      const salary = page.locator('.explorationGoals form').nth(2)
      await salary.locator('input[name="maxWeeklyWage"]').fill('18000')
      assert.equal(await salary.locator('input[name="economicContext"]').inputValue(), 'GAME')
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
      if (process.env.SESSION_SCREENSHOT_DIR) {
        await mkdir(process.env.SESSION_SCREENSHOT_DIR, { recursive: true })
        await page.screenshot({ path: join(process.env.SESSION_SCREENSHOT_DIR, `session-${locale}-${width}.png`), fullPage: true })
      }
      assert.deepEqual(requests, [])
    })
  })
}
