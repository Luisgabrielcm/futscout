import test from 'node:test'
import assert from 'node:assert/strict'
import { decideEaPersonalSalaryIdentity, type EaPersonalFacts } from '../../../lib/fc27EaIdentityPolicy'
const facts: EaPersonalFacts = { eaId: '123', catalogueEaId: '123', uniqueCanonicalId: true, catalogueBirth: '2000-01-02', saveBirth: '2000-01-02', staticBirthCompatible: true, staticGenderCompatible: true, resolvedNameCompatible: true, fictionalOrGeneratedEvidence: null, explicitGameOnlyEvidence: null, secondaryBirths: [] }
test('compatible EA identity needs no external provider link', () => assert.equal(decideEaPersonalSalaryIdentity(facts).allowed, true))
test('incomplete localization with exact EA ID and DOB is not a contradictory name', () => assert.equal(decideEaPersonalSalaryIdentity({ ...facts, resolvedNameCompatible: null, staticBirthCompatible: null }).allowed, true))
test('fictional, generated and explicit simulation scopes remain Game only', () => {
  for (const patch of [{ fictionalOrGeneratedEvidence: 'youth' }, { explicitGameOnlyEvidence: 'frozen-simulation-scope' }]) assert.equal(decideEaPersonalSalaryIdentity({ ...facts, ...patch }).allowed, false)
})
test('canonical and primary personal conflicts remain held', () => {
  for (const patch of [{ catalogueEaId: '124' }, { uniqueCanonicalId: false }, { saveBirth: '2000-01-03' }, { staticBirthCompatible: false }, { staticGenderCompatible: false }, { resolvedNameCompatible: false }]) assert.equal(decideEaPersonalSalaryIdentity({ ...facts, ...patch }).allowed, false)
})
test('verified same-person secondary day discrepancy preserves canonical date', () => {
  const input = { ...facts, secondaryBirths: [{ date: '2000-01-22', samePersonAlreadyVerified: true }] }, before = structuredClone(input)
  assert.deepEqual(decideEaPersonalSalaryIdentity(input), { allowed: true, reason: 'EXACT_EA_ID_AND_COMPATIBLE_PERSONAL_DATA', documentaryBirthVariation: true })
  assert.deepEqual(input, before)
})
test('different year or unverified secondary person is not accepted', () => {
  for (const doc of [{ date: '2001-01-02', samePersonAlreadyVerified: true }, { date: '2000-01-02', samePersonAlreadyVerified: false }]) assert.equal(decideEaPersonalSalaryIdentity({ ...facts, secondaryBirths: [doc] }).allowed, false)
})
