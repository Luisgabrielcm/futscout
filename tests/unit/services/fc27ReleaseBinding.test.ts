import test from 'node:test'
import assert from 'node:assert/strict'
import { fc27ReleaseGate, fc27PublicationReady, FC27_RELEASE_BINDING } from '../../../lib/fc27Economics'

test('frozen global artifact is opt-in and defaults to disabled', () => {
  assert.equal(fc27ReleaseGate().enabled, false)
  assert.equal(fc27PublicationReady(fc27ReleaseGate()), false)
  const gate = fc27ReleaseGate(true)
  assert.equal(fc27PublicationReady(gate), true)
  assert.equal(gate.artifactHash, '5be5df34dc256ab94cd529f39c34840b59eaacb58a609bcdf6fce3ee9c1355f1')
  assert.equal(FC27_RELEASE_BINDING.rightsEvidenceType, 'USER_CONFIRMED')
  assert.equal(fc27PublicationReady({ ...gate, rightsEvidence: null }), false)
  assert.equal(fc27PublicationReady({ ...gate, artifactHash: null }), false)
  assert.equal(fc27PublicationReady({ ...gate, commercialRights: 'UNKNOWN' }), false)
})
