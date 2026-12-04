import { classifyCareerIdentity, type CatalogIdentity, type SaveEconomicRow, type SaveBirthException } from './fc27Economics'

export type DocumentarySalaryIdentity = {
  eaId: number; birthDate: string; sourceBirthDate: string | null;
  scope: 'REAL_IDENTITY' | 'REAL_IDENTITY_GAME_REFERENCE' | 'REAL_CLUB_MEMBERSHIP_ONLY'; identityVerified: boolean;
  sourceUrl: string; sourceHash: string; evidenceRef: string;
  rosterBinding?: { exactUniqueNativeFullName: boolean; exactOfficialEaId: boolean; exactNativeClub: boolean;
    documentedPlayingRole: boolean; noNationalityConflict: boolean; nativeSourceHash: string;
    priorDecisionHash: string; realBirthDocumented: false };
}
export type DocumentaryBirthException = SaveBirthException & {
  exactSaveNameConfirmed: boolean; officialCanonicalBirthConfirmed: boolean; officialPageHash: string;
}
const sha = (v: string) => /^[a-f0-9]{64}$/.test(v)
const date = (v: string | null): v is string => !!v && /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
const https = (v: string) => { try { return new URL(v).protocol === 'https:' } catch { return false } }

// Pure preparation: no provider calls, identifier repairs, row creation or DOB writes.
// Membership-only evidence is a lead, never silently promoted into salary identity evidence.
export function finalizeFC27Identities(source: readonly SaveEconomicRow[], catalog: readonly CatalogIdentity[],
  proofs: readonly DocumentarySalaryIdentity[], exceptions: readonly DocumentaryBirthException[]) {
  const bySource = new Map<number, SaveEconomicRow>()
  for (const row of source) {
    if (bySource.has(row.eaId)) throw Error('FC27_DUPLICATE_SOURCE_ID')
    bySource.set(row.eaId, row)
  }
  const seen = new Set<string>()
  for (const p of catalog) {
    if (!p.externalId) continue
    if (seen.has(p.externalId)) throw Error('FC27_DUPLICATE_CATALOG_ID')
    seen.add(p.externalId)
  }
  const decisions: { playerId: string; eaId: string | null; before: string; after: string; reason: string }[] = []
  const result = catalog.map(original => {
    const row = bySource.get(Number(original.externalId)), before = classifyCareerIdentity(row, [original])
    let local = original, reason = 'PRESERVED_EXISTING_CLASSIFICATION'
    if (row && !row.fictionalEvidence && original.realIdentityEvidence?.status !== 'FICTIONAL_CONFIRMED') {
      const candidates = proofs.filter(p => {
        const r = p.rosterBinding
        const exactBirth = p.scope === 'REAL_IDENTITY' && date(p.sourceBirthDate) && p.birthDate === p.sourceBirthDate
        // A separately reviewed, explicit game-reference decision can establish
        // the same real person without claiming a documentary real birth date.
        const roster = p.scope === 'REAL_IDENTITY_GAME_REFERENCE' && p.sourceBirthDate === null && r &&
          r.exactUniqueNativeFullName && r.exactOfficialEaId && r.exactNativeClub && r.documentedPlayingRole &&
          r.noNationalityConflict && r.realBirthDocumented === false && sha(r.nativeSourceHash) && sha(r.priorDecisionHash)
        return String(p.eaId) === original.externalId && (exactBirth || roster) && p.identityVerified &&
          date(p.birthDate) && sha(p.sourceHash) && sha(p.evidenceRef) && https(p.sourceUrl)
      })
      const dates = new Set(candidates.map(p => p.birthDate))
      const contradictoryBirth = proofs.some(p => String(p.eaId) === original.externalId &&
        p.scope === 'REAL_IDENTITY' && p.identityVerified && date(p.sourceBirthDate) &&
        p.sourceBirthDate !== original.birthDate && sha(p.sourceHash) && sha(p.evidenceRef) && https(p.sourceUrl))
      if (before === 'GAME_ONLY' && !contradictoryBirth && dates.size === 1 && dates.has(original.birthDate!)) {
        const proof = candidates.slice().sort((a, b) => a.evidenceRef.localeCompare(b.evidenceRef))[0]
        local = { ...original, realIdentityEvidence: { eaId: row.eaId, birthDate: original.birthDate!,
          status: 'REAL_CONFIRMED', evidenceRef: proof.evidenceRef } }
        reason = proof.scope === 'REAL_IDENTITY_GAME_REFERENCE'
          ? 'EXACT_NATIVE_ID_UNIQUE_FULL_NAME_CLUB_ROLE_AND_NATIONALITY_GAME_REFERENCE_ONLY'
          : 'ARCHIVED_EXACT_BIRTH_DOCUMENTARY_REAL_IDENTITY'
      }
      const matching = exceptions.filter(p => String(p.eaId) === original.externalId &&
        p.canonicalBirthDate === original.birthDate && p.saveBirthDate === row.birthDate &&
        date(p.canonicalBirthDate) && date(p.saveBirthDate) && p.saveBirthDate !== p.canonicalBirthDate &&
        p.exactSaveNameConfirmed && p.officialCanonicalBirthConfirmed && sha(p.officialPageHash) && sha(p.evidenceRef))
      if (before === 'IDENTITY_CONFLICT' && matching.length === 1) {
        const proof = matching[0]
        local = { ...local, saveBirthException: { eaId: proof.eaId, canonicalBirthDate: proof.canonicalBirthDate,
          saveBirthDate: proof.saveBirthDate, evidenceRef: proof.evidenceRef },
          realIdentityEvidence: { eaId: row.eaId, birthDate: proof.canonicalBirthDate,
            status: 'REAL_CONFIRMED', evidenceRef: proof.evidenceRef } }
        reason = 'OFFICIAL_EA_CANONICAL_BIRTH_SAVE_DATE_EXCEPTION_NO_IDENTITY_WRITE'
      }
    }
    decisions.push({ playerId: original.id, eaId: original.externalId, before,
      after: classifyCareerIdentity(row, [local]), reason })
    return local
  })
  return { catalog: result, decisions, databaseWrites: 0 as const, identitiesCreated: 0 as const }
}

export type SalaryReference = { kind: string; amount: number | null; currency: string | null; period: string | null }
export function selectFC27Salary(context: 'GAME' | 'REAL', fc27: SalaryReference | undefined,
  previous: SalaryReference | undefined, retiredConfirmed: boolean): SalaryReference | undefined {
  if (context === 'REAL' && retiredConfirmed) return { kind: 'CONFIRMED_RETIREMENT', amount: 0, currency: 'EUR', period: 'WEEK' }
  if (fc27) return fc27
  if (context === 'REAL' && ['GENERIC_GAME_ONLY', 'SIMULATION_GAME_ONLY'].includes(previous?.kind ?? '')) return undefined
  return previous
}
