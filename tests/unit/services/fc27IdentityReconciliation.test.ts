import test from 'node:test'
import assert from 'node:assert/strict'
import { reconcileFC27Identities, type OfficialEaIdentity } from '../../../lib/fc27IdentityReconciliation'
import { classifyCareerIdentity, type SaveEconomicRow } from '../../../lib/fc27Economics'

const row: SaveEconomicRow = { eaId: 123, birthDate: '2000-01-01', fictionalEvidence: null,
  wageOriginalRaw: 100, contractValidUntilRaw: 2030, releaseClauseRaw: 0 }
const local = { id: 'p', externalId: '123', birthDate: '2000-01-01', hasRealIdentity: false }
const proof: OfficialEaIdentity = { eaId: 123, birthDate: '2000-01-01', provider: 'ea-ratings',
  sourceUrl: 'https://www.ea.com/games/ea-sports-fc/ratings', evidenceHash: 'a'.repeat(64) }

test('official cached identity confirms Real without an external association and leaves inputs intact', () => {
  const result = reconcileFC27Identities([row], [local], [proof])
  assert.equal(classifyCareerIdentity(row, [result.catalog[0]]), 'GAME_AND_REAL')
  assert.equal(classifyCareerIdentity(row, [local]), 'GAME_ONLY')
  assert.equal(result.databaseWrites, 0)
  assert.equal(result.catalog[0].externalId, local.externalId)
})

test('DOB mismatch, duplicates, fictional evidence and missing records never become forced Real matches', () => {
  for (const [rows, locals, proofs] of [
    [[row], [local], [{ ...proof, birthDate: '2000-01-02' }]],
    [[row], [local], [proof, proof]],
    [[row], [local, local], [proof]],
    [[{ ...row, fictionalEvidence: 'YOUTH' }], [local], [proof]],
    [[{ ...row, birthDate: '2000-01-02' }], [local], [proof]],
    [[], [local], [proof]],
  ] as const) {
    const result = reconcileFC27Identities(rows, locals, proofs)
    assert(result.catalog.every(p => classifyCareerIdentity(rows[0], [p]) !== 'GAME_AND_REAL'))
  }
  assert.equal(reconcileFC27Identities([row], [], [proof]).catalog.length, 0)
  assert.throws(() => reconcileFC27Identities([row], [local], [{ ...proof, sourceUrl: 'https://unverified.example' }]), /EVIDENCE_INVALID/)
})
