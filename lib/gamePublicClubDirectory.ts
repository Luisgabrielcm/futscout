import presence from './fc27PublicClubs1202.json'
import {eaLeagueDirectoryEvidence} from './eaLeagueDirectory'
import competitions from './fc27NativeCompetitionVisuals.json'
import { gameCareerLeagues, gameBrazilianClubGroup } from './gameCareerClubDirectory'
import { REST_OF_WORLD_SLUG } from './restOfWorldGame'

type Scope = { edition: string; version: string; sourceSha256?:string; snapshotId?:string } | null
const scope = (selection: Scope) => !selection || selection.edition === presence.edition && selection.version === presence.version &&
  (!selection.sourceSha256 || selection.sourceSha256 === eaLeagueDirectoryEvidence.sourceSha256) &&
  (!selection.snapshotId || selection.snapshotId === eaLeagueDirectoryEvidence.snapshotId)
const current = { edition: presence.edition, version: presence.version }

/** Exact male-club presence, independent of player licensing and current roster size.
 * The compact registry comes from the existing complete, verified native audit.
 * A selection from a different build must be reviewed before it can use this scope. */
export function gamePublicClubIds(selection: Scope): readonly string[] {
  return scope(selection) ? presence.clubs.map(([id]) => String(id)) : []
}

export function gamePublicClubGroups(selection: Scope) {
  if (!scope(selection)) return []
  const career = gameCareerLeagues(selection ?? current)
  const known = new Set(career.map(group => group.eaId))
  // Names are the audited native league labels; these groups are not Career
  // start leagues. Their EA IDs must not be replaced by provider IDs.
  const nativeNames:Record<number,string>={1003:'CONMEBOL Libertadores',1014:'CONMEBOL Sudamericana'}
  const other = [...new Set(presence.clubs.map(([, league]) => Number(league)))].filter(id => !known.has(id))
  return [...career, ...other.map(eaId => {
    const native = competitions.find(c => c.eaId === String(eaId))
    return { eaId, id: eaId === 76 ? REST_OF_WORLD_SLUG : native?.entityId ?? `ea-league-${eaId}`,
      slug: eaId === 76 ? REST_OF_WORLD_SLUG : native?.slug ?? `ea-league-${eaId}`,
      name: eaId === 76 ? 'Rest of World' : native?.name ?? nativeNames[eaId] ?? '—',
      clubEaIds: presence.clubs.filter(([, league]) => league === eaId).map(([id]) => String(id)) }
  })]
}

export function publicClubsInLeague(selection: Scope, slug?: string): readonly string[] {
  if (!slug) return gamePublicClubIds(selection)
  const brazil = gameBrazilianClubGroup(selection ?? current)
  return gamePublicClubGroups(selection).find(group => group.slug === slug)?.clubEaIds
    ?? (brazil?.slug === slug && scope(selection) ? brazil.clubEaIds : [])
}
