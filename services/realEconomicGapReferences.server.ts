import 'server-only'
import release from '../lib/realEconomicGapRelease.json'
import htmlRelease from '../lib/realEconomicHtmlGapRelease.json'
import { gameGapCells, type PublishedGameGapEntry } from '../lib/realEconomicGaps'

// A later copy can never replace an earlier player's frozen references.
const entries = new Map<string, PublishedGameGapEntry>()
const eaIds = new Set<string>()
for (const entry of [...release.entries, ...htmlRelease.entries] as PublishedGameGapEntry[]) {
  if (entries.has(entry.playerId) || eaIds.has(entry.eaId)) throw Error('REAL_GAP_RELEASE_DUPLICATE_IDENTITY')
  entries.set(entry.playerId, entry)
  eaIds.add(entry.eaId)
}
export function readRealEconomicGapReference(playerId: string, eaId: string | null | undefined, locale: 'pt' | 'en') {
  return gameGapCells(entries.get(playerId), playerId, eaId, locale)
}
