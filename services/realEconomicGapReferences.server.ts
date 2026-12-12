import 'server-only'
import release from '../lib/realEconomicGapRelease.json'
import { gameGapCells, type PublishedGameGapEntry } from '../lib/realEconomicGaps'

const entries = new Map((release.entries as PublishedGameGapEntry[]).map(entry => [entry.playerId, entry]))
export function readRealEconomicGapReference(playerId: string, eaId: string | null | undefined, locale: 'pt' | 'en') {
  return gameGapCells(entries.get(playerId), playerId, eaId, locale)
}
