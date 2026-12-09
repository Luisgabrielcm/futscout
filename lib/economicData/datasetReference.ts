import scope from './datasetReferenceScope.json'

export const DATASET_REFERENCE_PROVIDER = 'DCARIBOU_TRANSFERMARKT'
export const DATASET_REFERENCE_POLICY = 'owner-dcaribou-reference-v1'
export const datasetReferenceScope = scope.entries
export const datasetReferenceHashes = scope.entries.map(r => r.contentHash)
const bindings = new Map(scope.entries.map(r => [r.playerId + ':' + r.eaId + ':' + r.contentHash, r]))
/** Owner approval and publisher CC0 are recorded separately; no third-party licence is invented. */
export function approvedDatasetReference(playerId?: string, eaId?: string | null, contentHash?: string, policy?: string) {
  if (policy !== DATASET_REFERENCE_POLICY || !playerId || !eaId || !contentHash) return null
  return bindings.get(playerId + ':' + eaId + ':' + contentHash) ?? null
}
export const datasetReferenceSqlBindings = JSON.stringify(scope.entries.map(({ playerId, eaId, contentHash }) => ({ playerId, eaId, contentHash })))
