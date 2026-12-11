import historical from './historicalScope.json'
import dated from './dated389Scope.json'
import indie from './dated528Scope.json'
import starter from './dated857Scope.json'
import complement from './dated250Scope.json'
import recovered from './dated96Scope.json'
const scope = [...historical, ...dated, ...indie, ...starter, ...complement, ...recovered]

export const historicalPolicy = 'owner-historical-reference-20261209'
export const historicalProviders = [...new Set(scope.map(r => r.provider))]
export const historicalGroups = historicalProviders.map(provider => ({
  provider, hashes: scope.filter(r => r.provider === provider).map(r => r.contentHash),
}))
export const historicalBindings = JSON.stringify(scope.map(({playerId,eaId,provider,contentHash}) => ({playerId,eaId,provider,contentHash})))
export function historicalReference(id?: string, eaId?: string | null, provider?: string, hash?: string, policy?: string) {
  if (policy !== historicalPolicy) return null
  return scope.find(r => r.playerId === id && r.eaId === eaId && r.provider === provider && r.contentHash === hash) ?? null
}
