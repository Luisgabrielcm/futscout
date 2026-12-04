import { createHash } from 'node:crypto'
// Narrow economic-reference exception. Canonical dates are never rewritten.
export const FC27_BIRTH_REFERENCE_POLICY = Object.freeze({
  version: 'fc27-birth-reference-v1',
  artifactHash: '55cd27fd3c945417db7fdf712eab6ffda61f6b66f170d77e6512cd0b81dc28b0',
  authorizationRef: 'USER_AUTHORIZED_REMAINING_ECONOMIC_REFERENCES_2026-12-04',
  enabled: process.env.FUTSCOUT_FC27_BIRTH_REFERENCE_ENABLED === '1',
})
export type BirthReferenceFacts = {
  eaId: string; canonicalEaId: string | null; uniqueEaId: boolean
  canonicalBirth: string | null; saveBirth: string | null
  nameEvidenceRef: string | null; staticCanonicalBirthConfirmed: boolean
  officialCanonicalPersonRef: string | null; primaryClubPersonRef: string | null
  sourceGenderCompatible: boolean; sourceNationalityCompatible: boolean
  explicitFictionalGeneratedOrGameOnly: boolean
}
const digest = (v: string | null): v is string => !!v && /^[a-f0-9]{64}$/.test(v)
// The unchanged writer stores the birth evidence reference directly, and hashes
// the real-person evidence reference. Both must originate from the same proof.
export function samePersonBirthProof(birthRef: unknown, personRef: unknown) {
  return typeof birthRef === 'string' && digest(birthRef) &&
    createHash('sha256').update(birthRef).digest('hex') === personRef
}
const day = (v: string | null): v is string => !!v && /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
export function decideBirthReference(f: BirthReferenceFacts) {
  const held = (reason: string) => ({ allowed: false, reason, canonicalDateChanged: false })
  if (f.explicitFictionalGeneratedOrGameOnly) return held('EXPLICIT_GAME_ONLY_SCOPE')
  if (!/^[1-9]\d*$/.test(f.eaId) || f.eaId !== f.canonicalEaId || !f.uniqueEaId) return held('CANONICAL_EA_ID_CONFLICT')
  if (!day(f.canonicalBirth) || !day(f.saveBirth) || f.canonicalBirth === f.saveBirth) return held('BIRTH_EXCEPTION_NOT_VALID')
  if (!digest(f.nameEvidenceRef) || !f.sourceGenderCompatible || !f.sourceNationalityCompatible) return held('PERSONAL_IDENTITY_NOT_CORROBORATED')
  const sameYear = f.canonicalBirth.slice(0, 4) === f.saveBirth.slice(0, 4)
  if (!digest(f.officialCanonicalPersonRef) && !digest(f.primaryClubPersonRef) && !(sameYear && f.staticCanonicalBirthConfirmed))
    return held('INDEPENDENT_PERSON_OR_CANONICAL_BIRTH_EVIDENCE_REQUIRED')
  return { allowed: true, reason: 'SAME_EA_PERSON_ECONOMIC_REFERENCE_BIRTH_VARIANCE_PRESERVED', canonicalDateChanged: false }
}
