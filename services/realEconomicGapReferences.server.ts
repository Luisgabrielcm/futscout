import 'server-only'
import release from '../lib/realEconomicGapRelease.json'
import htmlRelease from '../lib/realEconomicHtmlGapRelease.json'
import contracts from '../lib/verifiedRealClubContracts.json'
import clubs from '../lib/reviewedRealClubs.json'
import { gameGapCells, reviewedRealClub, verifiedClubContractCell, type PublishedGameGapEntry, type ReviewedRealClub } from '../lib/realEconomicGaps'

const confirmedContracts = new Map(contracts.map(row => [row.playerId, row]))
const confirmedClubs = new Map((clubs as ReviewedRealClub[]).map(row => [row.playerId, row]))
if (confirmedClubs.size !== clubs.length) throw Error('REVIEWED_REAL_CLUB_DUPLICATE_IDENTITY')

// A later copy can never replace an earlier player's frozen references.
const entries = new Map<string, PublishedGameGapEntry>()
const eaIds = new Set<string>()
for (const entry of [...release.entries, ...htmlRelease.entries] as PublishedGameGapEntry[]) {
  if (entries.has(entry.playerId) || eaIds.has(entry.eaId)) throw Error('REAL_GAP_RELEASE_DUPLICATE_IDENTITY')
  entries.set(entry.playerId, entry)
  eaIds.add(entry.eaId)
}
export function readRealEconomicGapReference(playerId: string, eaId: string | null | undefined, locale: 'pt' | 'en', birthDate?: string | null) {
  const prior = gameGapCells(entries.get(playerId), playerId, eaId, locale)
  const confirmed = verifiedClubContractCell(confirmedContracts.get(playerId), playerId, eaId, locale, birthDate)
  return { ...prior, contract: confirmed ?? prior.contract }
}

export function readReviewedRealClub(player: Parameters<typeof reviewedRealClub>[1]) {
  return reviewedRealClub(confirmedClubs.get(player.id), player, new Date().toISOString().slice(0, 10))
}
