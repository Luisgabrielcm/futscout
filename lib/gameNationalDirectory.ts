import type { SelectedEaCatalog } from './selectedEaCatalog.server'
import { eaLeagueDirectoryEvidence } from './eaLeagueDirectory'
import { footballConfederation } from './footballConfederations'
import { nationalityKey } from './connectedNavigation'
import { localizedHref, type Locale } from './i18n'
import { displayNationality } from './i18n/countries'
import presence from './fc27GameNationalTeams1202.json'

export const GAME_CONFEDERATIONS = [
  { slug: 'uefa', name: 'UEFA' }, { slug: 'conmebol', name: 'CONMEBOL' },
  { slug: 'concacaf', name: 'Concacaf' }, { slug: 'caf', name: 'CAF' },
  { slug: 'afc', name: 'AFC' }, { slug: 'ofc', name: 'OFC' },
] as const
export type GameConfederation = typeof GAME_CONFEDERATIONS[number]
export type GameNationalTeam = {
  eaTeamId: string; name: string; countryKey: string; confederation: GameConfederation['slug']
  nativeCount: number; confirmedCount: number
}
function currentPresence(selection: SelectedEaCatalog | null): selection is SelectedEaCatalog {
  return !!selection && Object.entries(eaLeagueDirectoryEvidence).every(([key, value]) => selection[key as keyof SelectedEaCatalog] === value)
}
const memberships = new WeakMap<SelectedEaCatalog, Map<string, string[]>>()
export function gameNationalMemberIds(selection: SelectedEaCatalog | null, eaTeamId: string) {
  if (!currentPresence(selection)) return []
  let index = memberships.get(selection)
  if (!index) {
    index = new Map()
    const people = new Map<string, number>(), names = new Map(presence.map(t => [t.eaTeamId, t.name]))
    for (const row of Object.values(selection.players)) people.set(row.playerId, (people.get(row.playerId) ?? 0) + 1)
    for (const row of Object.values(selection.players)) {
      if (!row.available || row.lastVersion !== selection.version || people.get(row.playerId) !== 1 || row.gameNationalTeams?.length !== 1) continue
      const team = row.gameNationalTeams[0]
      if (names.get(team.eaTeamId) !== team.name) continue
      const ids = index.get(team.eaTeamId) ?? []
      ids.push(row.playerId)
      index.set(team.eaTeamId, ids)
    }
    memberships.set(selection, index)
  }
  return [...(index.get(eaTeamId) ?? [])]
}
// This is presence/size metadata only. Memberships always come from the current,
// authenticated selection, never from a nationality or the association's region.
export function gameNationalDirectory(selection: SelectedEaCatalog | null) {
  if (!currentPresence(selection)) return { available: false, teams: [] as GameNationalTeam[] }
  const teams = presence.flatMap(team => {
    const confederation = GAME_CONFEDERATIONS.find(c => c.name === footballConfederation(team.name))
    if (!confederation) return []
    return [{ eaTeamId: team.eaTeamId, name: team.name, countryKey: nationalityKey(team.name), confederation: confederation.slug,
      nativeCount: team.players, confirmedCount: gameNationalMemberIds(selection, team.eaTeamId).length }]
  })
  return { available: true, teams }
}
export function gameConfederationHref(locale: Locale, slug?: string) {
  return localizedHref(locale, '/confederacoes' + (slug ? '/' + slug : ''))
}
export function gameNationalTeamHref(locale: Locale, team: Pick<GameNationalTeam, 'confederation' | 'eaTeamId'>) {
  return gameConfederationHref(locale, team.confederation) + '/' + team.eaTeamId
}
export function filterGameNationalTeams(teams: readonly GameNationalTeam[], search: string, locale: Locale) {
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const term = normalize(search.trim().slice(0, 200))
  return teams.filter(t => normalize(t.name).includes(term) || normalize(displayNationality(t.name, locale)).includes(term))
    .sort((a, b) => displayNationality(a.name, locale).localeCompare(displayNationality(b.name, locale), locale) || Number(a.eaTeamId) - Number(b.eaTeamId))
}
export function gameCallupStatus(nativeCount: number, confirmedCount: number, visibleCount: number) {
  return visibleCount === 0 ? 'UNAVAILABLE' as const
    : confirmedCount === nativeCount && visibleCount === nativeCount ? 'COMPLETE' as const : 'PARTIAL' as const
}
