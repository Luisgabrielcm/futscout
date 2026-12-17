import 'server-only'
import release from '../lib/realEconomicGapRelease.json'
import htmlRelease from '../lib/realEconomicHtmlGapRelease.json'
import contracts from '../lib/verifiedRealClubContracts.json'
import { gameGapCells, verifiedClubContractCell, type PublishedGameGapEntry } from '../lib/realEconomicGaps'

const confirmedContracts = new Map(contracts.map(row => [row.playerId, row]))

// A later copy can never replace an earlier player's frozen references.
const entries = new Map<string, PublishedGameGapEntry>()
const eaIds = new Set<string>()
for (const entry of [...release.entries, ...htmlRelease.entries] as PublishedGameGapEntry[]) {
  if (entries.has(entry.playerId) || eaIds.has(entry.eaId)) throw Error('REAL_GAP_RELEASE_DUPLICATE_IDENTITY')
  entries.set(entry.playerId, entry)
  eaIds.add(entry.eaId)
}
export function readRealEconomicGapReference(playerId: string, eaId: string | null | undefined, locale: 'pt' | 'en') {
  const prior = gameGapCells(entries.get(playerId), playerId, eaId, locale)
  const confirmed = verifiedClubContractCell(confirmedContracts.get(playerId), playerId, eaId, locale)
  return { ...prior, contract: confirmed ?? prior.contract }
}
