import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

test('real React SSR: view actions wait for hydration, then the first click opens the list', { timeout: 60000 }, async () => {
  assert(process.env.PROFILE_PLAYWRIGHT_MODULE, 'Explicit isolated browser tooling required')
  const toolingUrl = pathToFileURL(process.env.PROFILE_PLAYWRIGHT_MODULE).href
  const tooling = createRequire(toolingUrl), { build } = tooling('esbuild'), React = tooling('react')
  const { renderToString } = tooling('react-dom/server'), root = resolve(import.meta.dirname, '..')
  const common = { absWorkingDir: root, bundle: true, write: false, logLevel: 'silent', jsx: 'automatic' }
  const serverBuild = await build({ ...common, platform: 'node', format: 'cjs', external: ['react', 'react/jsx-runtime'], stdin: { resolveDir: root, loader: 'tsx', contents: `export {default} from './app/components/CatalogViews'` } })
  const compiledModule = { exports: {} }
  new Function('module', 'exports', 'require', serverBuild.outputFiles[0].text)(compiledModule, compiledModule.exports, tooling)
  const Component = compiledModule.exports.default
  const browserBuild = await build({ ...common, platform: 'browser', format: 'iife', plugins: [{ name: 'isolated-react', setup(builder) {
    builder.onResolve({ filter: /^(react|react-dom)(\/.*)?$/ }, args => ({ path: tooling.resolve(args.path) }))
  } }], stdin: { resolveDir: root, loader: 'tsx', contents: `
    import React from 'react';import{hydrateRoot}from'react-dom/client';import CatalogViews from './app/components/CatalogViews';
    const locale=document.documentElement.lang==='pt-BR'?'pt':'en';
    hydrateRoot(document.getElementById('fixture'),<CatalogViews locale={locale} cards={<p data-fixture="cards">Synthetic cards</p>} list={<table data-fixture="list"><tbody><tr><td>Synthetic list</td></tr></tbody></table>}/>);
  ` } })
  const server = createServer((req, res) => {
    if (req.url === '/client.js') { res.setHeader('Content-Type', 'text/javascript'); res.end(browserBuild.outputFiles[0].text); return }
    const locale = req.url === '/pt' ? 'pt' : 'en'
    const html = renderToString(React.createElement(Component, { locale,
      cards: React.createElement('p', { 'data-fixture': 'cards' }, 'Synthetic cards'),
      list: React.createElement('table', { 'data-fixture': 'list' }, React.createElement('tbody', null, React.createElement('tr', null, React.createElement('td', null, 'Synthetic list')))) }))
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(`<!doctype html><html lang="${locale === 'pt' ? 'pt-BR' : 'en'}"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="fixture">${html}</div><script src="/client.js"></script></body></html>`)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`, { chromium } = await import(toolingUrl)
  const browser = await chromium.launch({ ...(process.platform === 'win32' ? { channel: 'msedge' } : {}), headless: true })
  try {
    for (const locale of ['pt','en']) for (const width of [320,1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } }), page = await context.newPage(), errors = []
      page.on('pageerror', error => errors.push(error.message))
      let release
      const blocked = new Promise(resolve => { release = resolve })
      await page.route('**/client.js', async route => { await blocked; await route.continue() })
      await page.goto(origin + '/' + locale, { waitUntil: 'commit' })
      const button = page.getByRole('button', { name: locale === 'pt' ? 'Lista' : 'List', exact: true })
      await button.waitFor(); assert.equal(await button.isDisabled(), true)
      let clicked = false
      const click = button.click({ timeout: 5000 }).then(() => { clicked = true })
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(clicked, false, 'Do not lose a click against an unhydrated enabled control')
      release(); await click
      await page.locator('[data-fixture="list"]').waitFor({ timeout: 5000 })
      assert.equal(await button.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(errors, [])
      await context.close()
    }
  } finally {
    await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve))
  }
})
