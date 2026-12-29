import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import { nationalityHref } from '../../../lib/connectedNavigation'
import { clubText } from '../../../lib/i18n/clubExperience'

const Flag = loadCatalogModule<typeof import('../../../app/components/CountryFlag')>('app/components/CountryFlag.tsx', {
  './PlayerImage': () => null,
}).default

for (const locale of ['pt', 'en'] as const) for (const context of ['GAME', 'REAL'] as const) {
  test(`${locale}/${context}: flag opens all French players, never a national-team roster`, () => {
    const html = renderToStaticMarkup(createElement(Flag, { locale, country: 'France', game: context === 'GAME', navigation: context }))
    const href = html.match(/href="([^"]+)"/)?.[1]
    assert(href)
    const url = new URL(href.replaceAll('&amp;', '&'), 'https://futscout.invalid')
    assert.equal(url.pathname, `/${locale}/selecoes/fr`)
    assert.equal(url.searchParams.get('economicContext'), context)
    assert.equal(url.searchParams.get('membershipContext'), context)
    assert.equal(url.searchParams.has('squad'), false)
    assert.equal(url.searchParams.has('nationalTeam'), false)
    assert(html.includes(`title="${clubText(locale, 'allPlayers')} · ${locale === 'pt' ? 'França' : 'France'}"`))
    assert(html.includes(`aria-label="${clubText(locale, 'allPlayers')} · ${locale === 'pt' ? 'França' : 'France'}"`))
    assert.equal(nationalityHref(locale, 'França', context), nationalityHref(locale, 'France', context))
  })
}

test('missing nationality has no fabricated destination or misleading link indicator', () => {
  const html = renderToStaticMarkup(createElement(Flag, { country: null, navigation: 'GAME' }))
  assert(!html.includes('<a '))
  assert(!html.includes('href='))
  assert(!html.includes('title='))
})

test('explicit team links remain distinct; a generic flag never silently replaces them', () => {
  const href = '/pt/selecoes/fr?economicContext=GAME&membershipContext=GAME&squad=1335'
  const html = renderToStaticMarkup(createElement(Flag, { country: 'France', navigation: { href } }))
  assert(html.includes('squad=1335'))
  assert(!html.includes('aria-label="Todos os jogadores'))
})

test('shared hover pointer, focus and card anchor protections are preserved', () => {
  const css = readFileSync('app/globals.css', 'utf8')
  assert.match(css, /body :is\([^\n]+\)\s*\{\s*cursor:\s*pointer/)
  assert.match(css, /:focus-visible/)
  assert.match(css, /\.cardNationality a\)[^\n]*z-index: 2/)
})
