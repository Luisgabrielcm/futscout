import scopeData from './ownerEconomicCompletionScope.json'

export type CompletionMarketResolution = {
  playerId: string; eaId: string; newHash: string; priorCurrentHash: string
  priorObservationId: string; priorRevision: number; priorDecisionHash: string
  resolution: string
}
export type CompletionGameClause = {
  playerId: string; eaId: string; birthDate: string; legacyClubId: string | null
  nativeContractYear: number; amount: string; currency: string
  clubSelection: { revisionId: string; version: number; revision: { contentHash: string } } | null
  evidenceRef: string
}
const scope = scopeData as unknown as { version: string; marketResolutions: CompletionMarketResolution[]; gameClauseReferences: CompletionGameClause[] }
const clauses = new Map(scope.gameClauseReferences.map(r => [r.playerId, r]))
export const completionMarketResolutions = scope.marketResolutions
export function permitsExactMarketSupersession(playerId: string, eaId: string | null, priorHash: string,
  priorObservationId: string, priorRevision: number, nextHash: string) {
  return scope.marketResolutions.some(r => r.playerId === playerId && r.eaId === eaId &&
    r.priorCurrentHash === priorHash && r.priorObservationId === priorObservationId &&
    r.priorRevision === priorRevision && r.newHash === nextHash)
}
export function hasCompletionClause(playerId: string) { return clauses.has(playerId) }
/** Frozen published references, never recalculated or described as native FC27. */
export function readCompletionClause(player: { id: string; externalId: string | null; dateOfBirth: Date | null; clubId: string | null },
  nativeContractYear: number | null, pin: { revisionId: string; version: number; revision: { contentHash: string } } | undefined) {
  const r = clauses.get(player.id)
  if (!r || player.externalId !== r.eaId || player.dateOfBirth?.toISOString().slice(0, 10) !== r.birthDate ||
      player.clubId !== r.legacyClubId || nativeContractYear !== r.nativeContractYear ||
      !/^\d+(?:\.\d{1,2})?$/.test(r.amount) || !Number.isFinite(Number(r.amount)) || Number(r.amount) <= 0 ||
      !['EUR', 'GBP', 'USD'].includes(r.currency)) return undefined
  if (r.clubSelection ? !pin || pin.revisionId !== r.clubSelection.revisionId || pin.version !== r.clubSelection.version ||
      pin.revision.contentHash !== r.clubSelection.revision.contentHash : !!pin) return undefined
  return { status: 'YES' as const, amount: Number(r.amount), currency: r.currency,
    reference: { sourceContext: 'REAL' as const, verifiedRealContract: false as const, evidenceRef: r.evidenceRef } }
}
