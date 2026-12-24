import { createHash } from 'node:crypto'
import { careerView, classifyCareerIdentity, confirmedRealIdentityRef, fc27PublicationReady, FC27_SAVE_SHA, FC27_SALARY_POLICY_VERSION, type CatalogIdentity, type FC27Gate, type SaveEconomicRow } from '../lib/fc27Economics'
import { validInstant } from '../lib/economicData/value'
import type { EconomicWrite } from './playerEconomicPersistence'

export function prepareFC27Writes(rows: readonly SaveEconomicRow[], catalog: readonly CatalogIdentity[], gate: FC27Gate, observedAt?: string) {
  if (fc27PublicationReady(gate) && (!observedAt || !validInstant(observedAt))) throw Error('FC27_OBSERVATION_TIME_REQUIRED')
  const counts: Record<string, number> = {}; const writes: EconomicWrite[] = []
  const seen = new Set<number>(); const index = new Map<string, CatalogIdentity[]>()
  for (const p of catalog) if (p.externalId) index.set(p.externalId, [...(index.get(p.externalId) ?? []), p])
  for (const row of rows) {
    if (seen.has(row.eaId)) throw Error('FC27_DUPLICATE_SOURCE_ID')
    seen.add(row.eaId)
    const locals = index.get(String(row.eaId)) ?? [], classification = classifyCareerIdentity(row, locals)
    counts[classification] = (counts[classification] ?? 0) + 1
    if (!fc27PublicationReady(gate) || !['GAME_AND_REAL', 'GAME_ONLY', 'FICTIONAL_GAME_PLAYER'].includes(classification) || !locals[0]) continue
    careerView(row, gate) // Validate original integer amounts and year before producing writes.
    const local = locals[0]
    const realIdentityEvidenceRef = classification === 'GAME_AND_REAL' ? confirmedRealIdentityRef(local) : null
    const birthExceptionRef = local.saveBirthException?.evidenceRef ?? 'NONE'
    const identity = { eaId: row.eaId, birthDate: local.birthDate, sourceBirthDate: row.birthDate,
      birthExceptionRef, classification, realIdentityEvidenceRef }
    const identityHash = createHash('sha256').update(JSON.stringify(identity)).digest('hex')
    for (const field of ['WAGE_WEEKLY', 'CONTRACT_UNTIL', 'RELEASE_CLAUSE'] as const) {
      const amount = field === 'WAGE_WEEKLY' ? row.wageOriginalRaw : field === 'RELEASE_CLAUSE' && row.releaseClauseRaw > 0 ? row.releaseClauseRaw : null
      const missing = field === 'RELEASE_CLAUSE' && row.releaseClauseRaw === 0
      const requestId = 'fc27_' + createHash('sha256').update(`${FC27_SALARY_POLICY_VERSION}:${gate.artifactHash}:${identityHash}:${local.id}:${field}`).digest('hex')
      writes.push({ expectedEaId: String(row.eaId), expectedBirthDate: local.birthDate!, selectCurrent: false, expectedRevision: null,
        observedAt: observedAt!, requestId, selectionReason: 'FC27_STAGE_ONLY', policyVersion: FC27_SALARY_POLICY_VERSION,
        state: { playerId: local.id, provider: 'FC27_CAREER', providerPlayerId: `EA_${row.eaId}`, context: 'EA_CAREER', field,
          snapshotVersion: 'economico-a-v1', presence: missing ? 'ABSENT' : 'VALUE', status: missing ? 'MISSING' : 'VALID',
          amount: amount === null ? null : `${amount}.00`, currency: amount === null ? null : gate.currency,
          period: field === 'WAGE_WEEKLY' ? 'WEEK' : null,
          contractUntil: field === 'CONTRACT_UNTIL' ? `${row.contractValidUntilRaw}-01-01` : null,
          datePrecision: field === 'CONTRACT_UNTIL' ? 'YEAR' : null,
          providerEffectiveAt: null, confidence: 'HIGH', matchState: 'MATCHED',
          metadata: { source: 'FC27_ECONOMICO_A', sourceVersion: FC27_SAVE_SHA, evidenceRef: gate.artifactHash!,
            fc27PolicyVersion: FC27_SALARY_POLICY_VERSION, fc27IdentityClass: classification, fc27BirthDate: local.birthDate!,
            fc27SourceBirthDate: row.birthDate!, fc27BirthExceptionRef: birthExceptionRef,
            fc27RealIdentityRef: realIdentityEvidenceRef ? createHash('sha256').update(realIdentityEvidenceRef).digest('hex') : 'UNKNOWN' } } })
    }
  }
  for (const local of catalog) if (!local.externalId || !seen.has(Number(local.externalId))) {
    const c = classifyCareerIdentity(undefined, [local]); counts[c] = (counts[c] ?? 0) + 1
  }
  return { counts, writes, blocked: !fc27PublicationReady(gate), marketValueWrites: 0 as const }
}
