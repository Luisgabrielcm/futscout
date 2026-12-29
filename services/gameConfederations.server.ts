import 'server-only'
import { cache } from 'react'
import { selectedEaCatalog } from '../lib/selectedEaCatalog.server'
import { gameNationalDirectory, gameNationalMemberIds, gameCallupStatus } from '../lib/gameNationalDirectory'
import { parsePlayerCatalogParams, type CatalogSearchParams } from '../lib/playerCatalogParams'
import { getGameNationalRoster } from './nationalRepresentationCatalog.server'
import { getPlayers } from './playerService'
import type { Locale } from '../lib/i18n'

export const getGameConfederations = cache(() => gameNationalDirectory(selectedEaCatalog()))

export async function getGameConfederationCallup(confederation: string, eaTeamId: string, input: CatalogSearchParams, locale: Locale) {
  const team = getGameConfederations().teams.find(t => t.confederation === confederation && t.eaTeamId === eaTeamId)
  if (!team) return null
  const native = await getGameNationalRoster(team.eaTeamId, team.countryKey, true)
  const verified = new Set(gameNationalMemberIds(selectedEaCatalog(), team.eaTeamId))
  const parsed = parsePlayerCatalogParams(input)
  const filters = { ...parsed, membershipContext: 'GAME' as const, economicContext: 'GAME' as const, nationalTeam: team.eaTeamId }
  // The existing reader authenticates native EA ID/person bindings and applies
  // visibility before counting, filtering, ordering and paginating the cards.
  const scope = { playerIds: (native?.playerIds ?? []).filter(id => verified.has(id)), locale }
  const roster = await getPlayers(filters, scope)
  const validCount = (count: number) => Number.isSafeInteger(count) && count >= 0 && count <= scope.playerIds.length
  if (!validCount(roster.total) || roster.players.some(p => !verified.has(p.id))) throw Error('GAME_CALLUP_PUBLIC_IDENTITY_OR_COUNT')
  const filtered = Object.entries(parsed).some(([key, value]) => value !== undefined &&
    !['page', 'pageSize', 'sort', 'membershipContext', 'economicContext', 'nationalTeam'].includes(key))
  const available = filtered ? (await getPlayers({ membershipContext: 'GAME', economicContext: 'GAME', nationalTeam: team.eaTeamId,
    pageSize: 1 }, { ...scope, skipEconomics: true })).total : roster.total
  if (!validCount(available)) throw Error('GAME_CALLUP_COVERAGE_COUNT')
  return { team, filters, roster, available, status: gameCallupStatus(team.nativeCount, team.confirmedCount, available) }
}
