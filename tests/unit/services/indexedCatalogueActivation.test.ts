import assert from 'node:assert/strict'
import test from 'node:test'
import { indexedCatalogueReadsEnabled } from '../../../lib/indexedCatalogueRead'

test('hosted successors use indexed reads without adding an environment key to the release contract', () => {
  assert.equal(indexedCatalogueReadsEnabled({ VERCEL_ENV: 'production' }), true)
  assert.equal(indexedCatalogueReadsEnabled({ VERCEL_ENV: 'preview' }), false)
  assert.equal(indexedCatalogueReadsEnabled({ FUTSCOUT_INDEXED_CATALOGUE_READS: '1' }), true)
  assert.equal(indexedCatalogueReadsEnabled({ VERCEL_ENV: 'production', FUTSCOUT_INDEXED_CATALOGUE_READS: '0' }), false)
})
