import test from 'node:test'
import assert from 'node:assert/strict'
import { preflightFC27 } from '../../../services/fc27EconomicPreflight'
import type { CatalogIdentity, SaveEconomicRow } from '../../../lib/fc27Economics'

test('read-only execution preflight binds approved proofs to current canonical IDs/DOB and remains commercially blocked', async () => {
  let inTransaction = false, readonly = false, transactions = 0, birthday = '2000-01-01'
  const row: SaveEconomicRow = { eaId: 123, birthDate: birthday, wageOriginalRaw: 100,
    contractValidUntilRaw: 2030, releaseClauseRaw: 0, fictionalEvidence: null }
  const approved: CatalogIdentity = { id: 'p', externalId: '123', birthDate: birthday, hasRealIdentity: false,
    realIdentityEvidence: { eaId: 123, birthDate: birthday, status: 'REAL_CONFIRMED', evidenceRef: 'a'.repeat(64) } }
  const guarded = () => { assert(inTransaction && readonly) }
  const tx = { $executeRawUnsafe: async (sql: string) => { assert(inTransaction); assert.equal(sql, 'SET TRANSACTION READ ONLY'); readonly = true },
    $queryRawUnsafe: async () => [{ transaction_read_only: readonly ? 'on' : 'off' }],
    $queryRaw: async () => { guarded(); return [] },
    player: { findMany: async () => { guarded(); return [{ id: 'p', externalId: '123', dateOfBirth: new Date(birthday),
      apiFootballId: null, marketValue: 999, marketCurrency: 'EUR' }] } },
    playerEconomicCurrent: { findMany: async () => { guarded(); return [] } } }
  const db = { $transaction: async (work: (value: typeof tx) => Promise<unknown>) => {
    transactions++; inTransaction = true; readonly = false
    try { return await work(tx) } finally { inTransaction = false }
  } } as unknown as Parameters<typeof preflightFC27>[0]
  const destination = { databaseId: 'rknsog8tmbl5u4xqbogxfux5', consoleEvidenceRef: 'SYNTHETIC_TEST_ONLY' }
  const result = await preflightFC27(db, [row], destination, [approved])
  assert.equal(result.identityClasses.GAME_AND_REAL, 1)
  assert.equal(result.approvedIdentityManifestUsed, true)
  assert.equal(result.ready, false); assert.equal(result.writesExecuted, 0)
  assert(result.blockers.includes('COMMERCIAL_CLEARANCE_AND_EXECUTION_BASELINE_REQUIRED'))
  birthday = '2000-01-02'
  await assert.rejects(preflightFC27(db, [row], destination, [approved]), /APPROVED_IDENTITY_BINDING_CHANGED/)
  assert.equal(transactions, 2)
})
