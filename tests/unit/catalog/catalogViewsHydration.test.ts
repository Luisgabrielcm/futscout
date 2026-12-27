import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

test('view switches are disabled in server HTML until client hydration binds their actions', () => {
  const Component = loadCatalogModule<typeof import('../../../app/components/CatalogViews')>('app/components/CatalogViews.tsx', { react: React }).default
  for (const locale of ['pt','en'] as const) {
    const html = renderToStaticMarkup(React.createElement(Component, { locale, cards: React.createElement('p', null, 'Synthetic cards'), list: React.createElement('table') }))
    const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map(match => match[0])
    assert.equal(buttons.length, 2)
    assert(buttons.every(button => /disabled=""/.test(button)))
    assert.match(html, /Synthetic cards/)
    assert.doesNotMatch(html, /<table/)
  }
})
