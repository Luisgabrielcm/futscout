import test from 'node:test'
import assert from 'node:assert/strict'
import { decideBirthReference, type BirthReferenceFacts } from '../../../lib/fc27BirthReferencePolicy'
const facts: BirthReferenceFacts = { eaId: '123', canonicalEaId: '123', uniqueEaId: true,
  canonicalBirth: '2000-01-02', saveBirth: '2000-02-02', nameEvidenceRef: 'a'.repeat(64),
  staticCanonicalBirthConfirmed: true, officialCanonicalPersonRef: null, primaryClubPersonRef: null,
  sourceGenderCompatible: true, sourceNationalityCompatible: true, explicitFictionalGeneratedOrGameOnly: false }
test('native ID and corroborated same-person exception never changes canonical date', () => {
  const before = structuredClone(facts)
  assert.deepEqual(decideBirthReference(facts), { allowed: true, reason: 'SAME_EA_PERSON_ECONOMIC_REFERENCE_BIRTH_VARIANCE_PRESERVED', canonicalDateChanged: false })
  assert.deepEqual(facts, before)
})
test('different birth year requires independent same-person evidence', () => {
  assert.equal(decideBirthReference({ ...facts, saveBirth: '2001-02-02' }).allowed, false)
  assert.equal(decideBirthReference({ ...facts, saveBirth: '2001-02-02', primaryClubPersonRef: 'b'.repeat(64) }).allowed, true)
})
test('ID conflicts, invalid dates, fictional scope and incompatible person evidence remain held', () => {
  for (const patch of [{ canonicalEaId: '124' }, { uniqueEaId: false }, { saveBirth: '2000-02-30' },
    { nameEvidenceRef: null }, { sourceGenderCompatible: false }, { sourceNationalityCompatible: false },
    { explicitFictionalGeneratedOrGameOnly: true }, { staticCanonicalBirthConfirmed: false }])
    assert.equal(decideBirthReference({ ...facts, ...patch }).allowed, false)
})
