import scope from './externalReferenceScope.json'

export const EXTERNAL_REFERENCE_PROVIDER = 'TRANSFERMARKT_REFERENCE'
export const EXTERNAL_REFERENCE_POLICY = 'owner-external-reference-75-v1'
export const externalReferenceScope = scope.entries
export const externalReferenceHashes = scope.entries.map(r => r.contentHash)
/** Exact observations only. Identity confidence is not independent price verification. */
export function approvedExternalReference(playerId?: string, eaId?: string | null, contentHash?: string, policy?: string) {
  if (policy !== EXTERNAL_REFERENCE_POLICY || !playerId || !eaId || !contentHash) return null
  return externalReferenceScope.find(r => r.playerId === playerId && r.eaId === eaId && r.contentHash === contentHash) ?? null
}
