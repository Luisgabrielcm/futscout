import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Runs against next start + the disposable PostgreSQL fixture. No Next, router,
// Image or navigation adapters are installed in this browser journey.
export async function runSessionAppBrowser({ origin, modulePath, output }) {
  const { chromium } = await import(pathToFileURL(modulePath))
  const browser = await chromium.launch({ headless: true, ...(process.env.SESSION_CHROMIUM_EXECUTABLE ? { executablePath: process.env.SESSION_CHROMIUM_EXECUTABLE } : {}) })
  const journeys = []
  try {
    const lengths=process.env.SESSION_LONG_JOURNEYS==='1'?[12,20]:[10]
    for (const locale of ['pt', 'en']) for (const width of [390, 1280]) for(const length of lengths) {
      const context = await browser.newContext({ viewport: { width, height: 900 } })
      const page = await context.newPage()
      page.setDefaultTimeout(30000)
      const errors = [], external = [], speculativeDataRequests = []
      const completed=[]
      const record=()=>completed.push({url:new URL(page.url()).pathname+new URL(page.url()).search})
      async function profileReady(){
        await page.waitForURL(url=>/\/fixture-player-\d+(?:\/vida-real)?$/.test(url.pathname))
        const id=new URL(page.url()).pathname.match(/fixture-player-(\d+)/)?.[1]
        assert.ok(id)
        await page.getByRole('heading',{name:`Fixture Player ${id}`,exact:true}).waitFor()
        await page.waitForFunction(()=>{
          const href=document.querySelector('.playerExperienceNav a[aria-current="page"]')?.getAttribute('href')
          return href && new URL(href,location.origin).pathname===location.pathname
        })
        assert.equal(await page.locator('[data-runtime-error="true"]').count(),0)
        await page.waitForFunction(()=>Array.from(document.images).filter(i=>i.getBoundingClientRect().top<innerHeight).every(i=>i.complete&&i.naturalWidth>0))
      }
      page.on('pageerror', error => errors.push(error.message))
      page.on('console', message => { if(message.type()==='error') errors.push(message.text()) })
      page.on('request', request => {
        const url = new URL(request.url()), headers = request.headers()
        const speculative = headers['next-router-prefetch'] === '1' ||
          'next-router-segment-prefetch' in headers || /prefetch/.test(headers.purpose ?? headers['sec-purpose'] ?? '')
        if (url.origin === origin && speculative && /^\/(pt|en)\/jogadores(?:\/|$)/.test(url.pathname))
          speculativeDataRequests.push(url.pathname)
      })
      await context.route('**/*', async route => {
        const url = route.request().url()
        if (url.startsWith(origin + '/')) return route.continue()
        if (/^https?:/.test(url)) { external.push(url); return route.abort() }
        return route.continue()
      })
      try {
        await page.goto(`${origin}/${locale}/jogadores?position=MC&page=3`)
        await page.locator('.playerCard').nth(23).waitFor()
        record()
        const target = page.locator('.playerCard').nth(9)
        const slug = await target.getAttribute('data-player-slug')
        await target.locator('.playerCardLink').click()
        await page.locator('h1').filter({ hasText: 'Fixture Player' }).waitFor()
        assert.equal(new URL(page.url()).searchParams.get('catalog'), 'position=MC&page=3')
        record()
        const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('futscout:catalog-return:v1')))
        assert.equal(saved.slug, slug)
        await page.locator('a.backButton').first().click()
        await page.locator(`[data-player-slug="${slug}"][data-last-viewed="true"]`).waitFor()
        await page.waitForFunction(y => Math.abs(scrollY - y) < 3, saved.y)
        assert.equal(new URL(page.url()).searchParams.get('position'), 'MC')
        assert.equal(new URL(page.url()).searchParams.get('page'), '3')
        record()

        for (const index of [0, 1]) {
          const button = page.locator('.playerCard').nth(index).locator('.playerActionButtons button').nth(1)
          await button.click()
          await page.waitForFunction(i => document.querySelectorAll('.playerCard')[i]?.querySelectorAll('.playerActionButtons button')[1]?.getAttribute('aria-pressed') === 'true', index)
        }
        await page.locator('.comparisonDock a').click()
        await page.locator('.comparisonSelection').waitFor()
        record()
        assert.equal(new URL(page.url()).searchParams.get('catalog'), 'position=MC&page=3')
        await page.locator('.comparisonSelection button').first().click()
        await page.waitForFunction(() => new URLSearchParams(location.search).get('players')?.split(',').length === 1)
        record()
        assert.equal(new URL(page.url()).searchParams.get('catalog'), 'position=MC&page=3')
        await page.locator('.comparisonSelection a').nth(1).click()
        await page.locator('.playerCard').nth(23).waitFor()
        record()
        assert.equal(new URL(page.url()).searchParams.get('position'), 'MC')
        assert.equal(new URL(page.url()).searchParams.get('page'), '3')
        await page.screenshot({ path: join(output, `app-${locale}-${width}.png`), fullPage: true })

        // Page 2 -> last result on page 1 -> first result on page 2.
        // The explicit page=1 sentinel must survive real App Router transitions.
        await page.goto(`${origin}/${locale}/jogadores?page=2`)
        await page.locator('.playerCard').nth(23).waitFor()
        record()
        const firstHref = await page.locator('.playerCardLink').first().getAttribute('href')
        await page.locator('.playerCardLink').first().click()
        const previous = page.locator('[data-growth-event="result_previous"]')
        await previous.waitFor()
        record()
        const previousUrl = new URL(await previous.getAttribute('href'), origin)
        assert.equal(previousUrl.searchParams.get('catalog'), 'page=1')
        await previous.click()
        await page.waitForURL(url => url.pathname === previousUrl.pathname && url.searchParams.get('catalog') === 'page=1')
        const next = page.locator('[data-growth-event="result_next"]')
        // App Router can retain the outgoing route while the new neighbours
        // stream. Wait for the destination link, not the old visible element.
        await page.waitForFunction(href => document.querySelector('[data-growth-event="result_next"]')?.getAttribute('href') === href, firstHref)
        assert.equal(await next.getAttribute('href'), firstHref)
        record()
        await next.click()
        await page.waitForURL(url => url.pathname === new URL(firstHref, origin).pathname && url.searchParams.get('catalog') === 'page=2')
        await profileReady();record()
        assert.equal(completed.length,10)
        if(length>10){
          const favorite=page.locator('.playerActions .playerActionButtons button').first()
          await favorite.click()
          await page.waitForFunction(()=>document.querySelector('.playerActions .playerActionButtons button')?.getAttribute('aria-pressed')==='true')
          await page.locator('.playerExperienceNav a').nth(1).click()
          await page.waitForURL(url=>url.pathname.endsWith('/vida-real'));await profileReady();record()
          await page.locator('.playerExperienceNav a').first().click()
          await page.waitForURL(url=>!url.pathname.endsWith('/vida-real'));await profileReady();record()
        }
        if(length===20){
          await page.goto(`${origin}/${locale}/favoritos`,{waitUntil:'domcontentloaded'})
          await page.locator('.playerCard').first().waitFor();record()
          await page.locator('.playerCardLink').first().click();await profileReady();record()
          await page.locator('[data-growth-event="discovery_position"]').click()
          await page.locator('.playerCard').nth(23).waitFor();record()
          await page.locator('.playerCardLink').first().click();await profileReady();record()
          await page.locator('.playerExperienceNav a').nth(1).click()
          await page.waitForURL(url=>url.pathname.endsWith('/vida-real'));await profileReady();record()
          await page.locator('.playerExperienceNav a').first().click()
          await page.waitForURL(url=>!url.pathname.endsWith('/vida-real'));await profileReady();record()
          await page.goto(`${origin}/${locale}/jogadores?economicContext=GAME&maxWeeklyWage=10000&sort=wage-asc`,{waitUntil:'domcontentloaded'})
          await page.locator('[data-catalog-state="ready"] .playerCard').nth(23).waitFor()
          assert.ok((await page.locator('.playerCard').first().textContent()).includes('€'));record()
          await page.locator('.playerCardLink').first().click();await profileReady()
          await page.locator('[data-growth-event="result_next"]').waitFor();record()
        }
        assert.equal(completed.length,length)
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Horizontal overflow')
        assert.deepEqual(errors, [], 'Client hydration/runtime errors')
        assert.deepEqual(speculativeDataRequests, [], 'Data-heavy catalog/profile routes must wait for navigation intent')
        assert.ok(!external.some(url => /google-analytics|googletagmanager|doubleclick|api-football|api-sports/i.test(url)), 'Unexpected measurement or provider request')
        await page.screenshot({path:join(output,`session-${locale}-${width}-${length}.png`),fullPage:true})
        journeys.push({ locale, width, pages:completed.length, completed, passed: true, externalRequestsBlocked: external.length, speculativeDataRequests: speculativeDataRequests.length,
          checks: ['real App Router', 'filtered profile return and scroll', 'comparison/removal/context', 'page 2/1 neighbour boundary', 'no horizontal overflow', 'no analytics/provider calls'] })
      } catch (error) {
        await page.screenshot({ path: join(output, `failure-${locale}-${width}.png`), fullPage: true }).catch(() => {})
        await writeFile(join(output, `failure-${locale}-${width}.json`), JSON.stringify({ url: page.url(), errors, external, error: error.stack }, null, 2))
        throw error
      } finally { await context.close() }
    }
    return { status: 'passed', journeys }
  } finally { await browser.close() }
}
