// Salary-reference eligibility only. Never changes a canonical person, DOB or contract verification.
export const FC27_EA_IDENTITY_POLICY = Object.freeze({
  version: 'fc27-ea-personal-consistency-v1',
  artifactHash: '224ec52bf201254e02356f5db91ddc1ddc8658f42ad870b750297a3e7f1cf4e2',
  authorizationRef: 'USER_AUTHORIZED_EA_PERSONAL_COMPATIBILITY_2026-12-04',
  enabled: process.env.FUTSCOUT_FC27_EA_IDENTITY_ENABLED === '1',
})

export type EaPersonalFacts = {
  eaId: string; catalogueEaId: string | null; uniqueCanonicalId: boolean
  catalogueBirth: string | null; saveBirth: string | null
  staticBirthCompatible: boolean | null; staticGenderCompatible: boolean | null
  resolvedNameCompatible: boolean | null
  fictionalOrGeneratedEvidence: string | null; explicitGameOnlyEvidence: string | null
  secondaryBirths: readonly { date: string; samePersonAlreadyVerified: boolean }[]
}
const validDay = (v: string | null): v is string => !!v && /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v

export function decideEaPersonalSalaryIdentity(f: EaPersonalFacts) {
  const hold = (reason: string) => ({ allowed: false, reason, documentaryBirthVariation: false })
  if (f.fictionalOrGeneratedEvidence || f.explicitGameOnlyEvidence) return hold('EXPLICIT_FICTIONAL_GENERATED_OR_SIMULATION_GAME_ONLY')
  if (!/^[1-9]\d*$/.test(f.eaId) || f.eaId !== f.catalogueEaId || !f.uniqueCanonicalId) return hold('CANONICAL_EA_ID_CONFLICT')
  if (!validDay(f.catalogueBirth) || !validDay(f.saveBirth) || f.catalogueBirth !== f.saveBirth) return hold('CANONICAL_SAVE_BIRTH_CONFLICT')
  if (f.staticBirthCompatible === false || f.staticGenderCompatible === false || f.resolvedNameCompatible === false)
    return hold('PRIMARY_PERSONAL_DATA_CONFLICT')
  if (f.secondaryBirths.some(p => !validDay(p.date) || !p.samePersonAlreadyVerified || p.date.slice(0, 4) !== f.catalogueBirth!.slice(0, 4)))
    return hold('SECONDARY_DOCUMENT_PERSON_OR_BIRTH_YEAR_CONFLICT')
  return { allowed: true, reason: 'EXACT_EA_ID_AND_COMPATIBLE_PERSONAL_DATA',
    documentaryBirthVariation: f.secondaryBirths.some(p => p.date !== f.catalogueBirth) }
}
