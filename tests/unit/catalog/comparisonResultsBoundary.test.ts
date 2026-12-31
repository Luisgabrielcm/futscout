import assert from 'node:assert/strict'
import test from 'node:test'
import * as React from 'react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

for (const locale of ['pt', 'en'] as const) test(`${locale}: result boundary hides old numbers during a shared-store change`, () => {
  let ready = false, slugs = ['new-a', 'b']
  const Boundary = loadCatalogModule<typeof import('../../../app/components/ComparisonResultsBoundary')>('app/components/ComparisonResultsBoundary.tsx', {
    react: React, './usePlayerSelections': { usePlayerSelections: () => ({ ready, slugs }) },
  }).default
  const render = () => renderToStaticMarkup(createElement(Boundary, { locale, players: ['a', 'b'], children: createElement('p', null, 'Old pair numbers') }))
  assert.match(render(), /Old pair numbers/, 'server output remains stable before hydration')
  ready = true
  assert.doesNotMatch(render(), /Old pair numbers/)
  assert.match(render(), locale === 'pt' ? /Atualizando a comparação/ : /Updating comparison/)
  slugs = ['a', 'b']
  assert.match(render(), /Old pair numbers/)
})
