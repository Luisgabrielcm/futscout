import test from 'node:test'
import assert from 'node:assert/strict'
import { createPublicRootProofMemo } from '../../../lib/publicRootProofMemo'

test('root certificate memo is bounded to a public read and the exact source generation', async () => {
  const memo = createPublicRootProofMemo(); let calls = 0
  const work = async () => { calls++; return { authenticatedHash: 'approved' } }
  await memo.run(async () => {
    const values = await Promise.all(Array.from({ length: 114 }, () => memo.read('generation-a:scope', work)))
    assert.equal(calls, 1); assert(values.every(value => value.authenticatedHash === 'approved'))
    await memo.read('generation-b:scope', work); assert.equal(calls, 2)
  })
  await memo.run(() => memo.read('generation-a:scope', work)); assert.equal(calls, 3)
  await memo.read('generation-a:scope', work); assert.equal(calls, 4)
})

test('failed root verification is never converted to approval or retained for a later read', async () => {
  const memo = createPublicRootProofMemo(); let calls = 0
  await memo.run(async () => {
    await assert.rejects(memo.read('generation', async () => { calls++; throw Error('IDENTITY_CHANGED') }), /IDENTITY_CHANGED/)
    assert.equal(await memo.read('generation', async () => { calls++; return 'verified' }), 'verified')
  })
  assert.equal(calls, 2)
})

test('a certificate expiring within a long read is refreshed and a newly expired result fails closed', async () => {
  const memo = createPublicRootProofMemo(); let now = 0, calls = 0
  await memo.run(async () => {
    const work = async () => ({ until: ++calls * 10 })
    assert.equal((await memo.read('root', work, value => now < value.until)).until, 10)
    now = 11
    assert.equal((await memo.read('root', work, value => now < value.until)).until, 20)
    now = 100
    await assert.rejects(memo.read('root', work, value => now < value.until), /EXPIRED/)
  })
  assert.equal(calls, 3)
})
