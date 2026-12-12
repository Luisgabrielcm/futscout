import type { CatalogIdentity, SaveEconomicRow } from './fc27Economics'
import { classifyCareerIdentity } from './fc27Economics'

export type OfficialEaIdentity = {
  eaId: number; birthDate: string; provider: 'ea-ratings'; sourceUrl: string; evidenceHash: string
}
// Offline reconciliation only. No name-only association, ID repair, writes,
// retirement inference or creation of missing catalog players.
export function reconcileFC27Identities(rows: readonly SaveEconomicRow[], catalog: readonly CatalogIdentity[],
  official: readonly OfficialEaIdentity[]) {
  const byEa = new Map<number, OfficialEaIdentity[]>()
  for (const proof of official) {
    if (proof.provider !== 'ea-ratings' || proof.sourceUrl !== 'https://www.ea.com/games/ea-sports-fc/ratings' ||
      !Number.isSafeInteger(proof.eaId) || proof.eaId <= 0 || !/^[a-f0-9]{64}$/.test(proof.evidenceHash) ||
      !/^\d{4}-\d\d-\d\d$/.test(proof.birthDate) || !Number.isFinite(Date.parse(proof.birthDate)) ||
      new Date(proof.birthDate).toISOString().slice(0, 10) !== proof.birthDate) throw Error('FC27_OFFICIAL_IDENTITY_EVIDENCE_INVALID')
    byEa.set(proof.eaId, [...(byEa.get(proof.eaId) ?? []), proof])
  }
  const source = new Map<number, SaveEconomicRow>()
  for (const row of rows) {
    if (source.has(row.eaId)) throw Error('FC27_DUPLICATE_SOURCE_ID')
    source.set(row.eaId, row)
  }
  const counts = new Map<string, number>()
  for (const local of catalog) if (local.externalId) counts.set(local.externalId, (counts.get(local.externalId) ?? 0) + 1)
  const decisions: { playerId: string; eaId: string | null; decision: string; evidenceRef: string | null }[] = []
  const reconciled = catalog.map(local => {
    const row = source.get(Number(local.externalId)), proofs = byEa.get(Number(local.externalId)) ?? []
    const before = classifyCareerIdentity(row, (counts.get(local.externalId ?? '') ?? 0) > 1 ? [local, local] : [local])
    let updated = local, decision = before as string, evidenceRef: string | null = null
    if (row && before === 'GAME_ONLY' && !local.realIdentityEvidence && proofs.length) {
      if (proofs.length !== 1 || proofs[0].birthDate !== local.birthDate) decision = 'OFFICIAL_IDENTITY_REVIEW'
      else {
        evidenceRef = proofs[0].evidenceHash
        updated = { ...local, realIdentityEvidence: { eaId: row.eaId, birthDate: row.birthDate!,
          evidenceRef, status: 'REAL_CONFIRMED' } }
        decision = 'REAL_CONFIRMED_OFFICIAL_EA_ID_AND_DOB'
      }
    }
    decisions.push({ playerId: local.id, eaId: local.externalId, decision, evidenceRef })
    return updated
  })
  return { catalog: reconciled, decisions, databaseWrites: 0 as const }
}
