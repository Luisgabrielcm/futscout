import { completionMarketResolutions } from './ownerEconomicCompletion'
import holds from './publicationHolds.json'
import resolutions from './referenceReviewResolutions.json'

// Sanitized, versioned eligibility decisions only. No prices, credentials, datasets
// or runtime filesystem access. A new observation never silently clears a hold.
export const marketValueHeldPlayerIds = holds.entries.map(entry => entry.playerId)
export const marketValueHeldEaIds = holds.entries.map(entry => entry.eaId)
const byPlayer = new Map(holds.entries.map(entry => [entry.playerId, entry]))
const byEa = new Map(holds.entries.map(entry => [entry.eaId, entry]))
// A review of an old estimate is not a blanket approval of another source.
// Only the individually reviewed external State hash can supersede that review.
const legacyReviewReferences = resolutions.entries.filter(entry => {
  const hold = byPlayer.get(entry.playerId)
  return ['LIVE_FOOTBALL', 'DCARIBOU_TRANSFERMARKT', 'INDIEAPIS_FOTMOB_DATED', 'INDIEAPIS_TRANSFERMARKT_DATED'].includes(entry.provider) && hold?.eaId === entry.eaId &&
    hold.decisionHash === entry.priorDecisionHash && hold.reviewRequired && !hold.activityHold
})
export const approvedReviewReferences = [...legacyReviewReferences, ...completionMarketResolutions.filter(entry => {
  const hold = byPlayer.get(entry.playerId)
  return hold?.eaId === entry.eaId && hold.decisionHash === entry.priorDecisionHash && hold.reviewRequired && !hold.activityHold
}).map(entry => ({ playerId: entry.playerId, eaId: entry.eaId, provider: 'FUTSCOUT_VALUE', contentHash: entry.newHash, priorDecisionHash: entry.priorDecisionHash, resolution: entry.resolution }))]
export function publicationHoldFor(playerId?: string, eaId?: string | null,
  reference?: { provider?: string; contentHash?: string }) {
  const hold = (playerId ? byPlayer.get(playerId) : undefined) ?? (eaId ? byEa.get(eaId) : undefined)
  if (hold && !hold.activityHold && approvedReviewReferences.some(entry => entry.playerId === playerId &&
    entry.eaId === eaId && entry.provider === reference?.provider && entry.contentHash === reference?.contentHash))
    return { ...hold, reviewRequired: false }
  return hold
}
