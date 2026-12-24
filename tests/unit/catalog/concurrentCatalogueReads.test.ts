import assert from 'node:assert/strict'
import test from 'node:test'
import { concurrentCatalogueReads } from '../../../lib/concurrentCatalogueReads'

test('only overlapping reads of the same public selection are shared', async () => {
  const share = concurrentCatalogueReads<string, number>(4)
  let version = 1
  let reads = 0
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  const first = share('GAME', async () => { reads++; await waiting; return version })
  const same = share('GAME', async () => { reads++; return 999 })
  assert.equal(await share('REAL', async () => 2), 2)
  release()
  assert.deepEqual(await Promise.all([first, same]), [1, 1])
  assert.equal(reads, 1)
  version++
  assert.equal(await share('GAME', async () => version), 2)
})

test('a failed read is released and can be retried', async () => {
  const share = concurrentCatalogueReads<string, number>(1)
  await assert.rejects(share('GAME', async () => { throw Error('pool busy') }), /pool busy/)
  assert.equal(await share('GAME', async () => 1), 1)
})
