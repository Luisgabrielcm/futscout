import {nacionalFinalIdentity} from './clubDimayorAuthority'
import { realTeamProviderId } from './clubRealTeamIdentity'
import currentBindings from "./data/clubCompetitionIdentities.json"
import historicalBindings from "./data/clubHistoricalCompetitionIdentities.json"
import { jamshedpurFinalIdentity } from "./clubHistoricalCompetition"
const bindings = [...currentBindings, ...historicalBindings]
import { competitionHash } from "./clubCompetitionIntegrity"

export type CompetitionIdentity = typeof bindings[number] & { sourceParticipants?: readonly { providerTeamId: number; country: string; national: boolean }[]; allowCurrentAfterSeasonEnd?: boolean }
const supersededIdentityIds = new Set(["api-football-135-2026-real-v1","api-football-253-2026-real-v1","api-football-323-2026-real-v2","api-football-203-2026-real-v1","api-football-94-2026-real-v1","api-football-128-2026-real-v1","api-football-144-2026-real-v1","api-football-136-2026-real-v1","api-football-103-2026-real-v1","api-football-119-2026-real-v1","api-football-141-2026-real-v2","api-football-62-2026-real-v1","api-football-292-2026-real-v1","api-football-169-2026-real-v1","api-football-113-2026-real-v1","api-football-106-2026-real-v1","api-football-283-2026-real-v1","api-football-80-2026-real-v2","api-football-42-2026-real-v2","api-football-357-2026-real-v1","api-football-88-2026-real-v2","api-football-207-2026-real-v1","api-football-307-2026-real-v2","api-football-318-2026-real-v1","api-football-323-2026-real-v1", "api-football-307-2026-real-v1", "api-football-88-2026-real-v1", "api-football-141-2026-real-v1", "api-football-42-2026-real-v1", "api-football-80-2026-real-v1", "api-football-179-2026-real-v1", "api-football-218-2026-real-v1"])
export type IdentityClub = { id: string; slug: string; apiFootballId: number | null; leagueId?: string; externalId?: string | null }
export function approvedCompetitionIdentity(leagueId: string, providerLeagueId: number, season: number, historicalId?: string): CompetitionIdentity | null {
  const matches = bindings.filter(row => row.leagueId === leagueId && row.providerLeagueId === providerLeagueId && row.season === season && row.domain === "REAL_COMPETITION_SEASON" && (historicalId ? row.id === historicalId : !supersededIdentityIds.has(row.id)))
  if (matches.length > 1) throw Error("COMPETITION_IDENTITY_AMBIGUOUS")
  return matches[0] ?? null
}
export function sameCompetitionClub(binding: CompetitionIdentity, club: IdentityClub) {
  return binding.members.some(member => member.clubId === club.id && member.slug === club.slug && member.providerTeamId === realTeamProviderId(club, binding.season) && member.expectedCatalogLeagueId === club.leagueId && member.eaClubId === club.externalId)
}
/** Renewal stays on the exact authenticated member set, including historical versions. */
export function competitionIdentityForClubs(input: {leagueId:string;providerLeagueId:number;season:number;leagueCountry:string;clubs:readonly IdentityClub[]}) {
  if (new Set(input.clubs.map(club=>club.id)).size !== input.clubs.length) throw Error('COMPETITION_DUPLICATE_MEMBER')
  const matches = bindings.filter(binding=>binding.leagueId===input.leagueId && binding.providerLeagueId===input.providerLeagueId &&
    binding.season===input.season && binding.expectedLocalCountry===input.leagueCountry && binding.members.length===input.clubs.length &&
    input.clubs.every(club=>sameCompetitionClub(binding,club)))
  if (matches.length !== 1) throw Error('CLUB_RENEWAL_ADMITTED_MEMBERSHIP_CHANGED')
  return {id:matches[0].id,hash:competitionHash(matches[0])}
}
export function assertCompetitionIdentity(binding: CompetitionIdentity, input: {
  localCountry: string; sourceCountry: string; sourceCountryCode: string | null; teamIds: number[]; clubs: readonly IdentityClub[];
}) {
  if (binding.version !== 1 || input.localCountry !== binding.expectedLocalCountry || input.sourceCountry !== binding.country.name || input.sourceCountryCode !== binding.country.code) throw Error("COMPETITION_COUNTRY_BINDING_CHANGED")
  const expected = (binding.sourceParticipants ?? binding.members).map(row => row.providerTeamId).sort((a,b) => a-b)
  if (new Set(expected).size !== expected.length || binding.members.some(member => !expected.includes(member.providerTeamId))) throw Error("COMPETITION_PARTICIPANTS_AMBIGUOUS")
  if (JSON.stringify([...input.teamIds].sort((a,b) => a-b)) !== JSON.stringify(expected)) throw Error("COMPETITION_PARTICIPANTS_CHANGED")
  if (input.clubs.length !== binding.members.length || input.clubs.some(club => !sameCompetitionClub(binding, club))) throw Error("COMPETITION_CLUB_BINDING_CHANGED")
  return { id: binding.id, hash: competitionHash(binding) }
}
export function competitionIdentityByRef(ref?: { id: string; hash: string } | null): CompetitionIdentity | null {
  if (!ref) return null
  const binding = bindings.find(row => row.id === ref.id)
  if (!binding || competitionHash(binding) !== ref.hash) throw Error("COMPETITION_IDENTITY_VERSION_CHANGED")
  return binding
}
export function realCompetitionLeagueForClub(clubId: string, providerTeamId: number, catalogLeagueId: string, now = new Date()) {
  const day = now.toISOString().slice(0,10)
  // The newly reviewed Brazilian final routes after season end; the selected reader still proves finality.
  const candidates = bindings.filter(binding => !supersededIdentityIds.has(binding.id) && binding.seasonStart <= day && (day <= binding.seasonEnd || ('allowCurrentAfterSeasonEnd' in binding && binding.allowCurrentAfterSeasonEnd === true) || binding.providerLeagueId === 71 && binding.season === 2026 && binding.leagueId === 'real-competition-api-football-71' || (binding.id === jamshedpurFinalIdentity || binding.id===nacionalFinalIdentity)) && binding.members.some(row => row.clubId === clubId && row.providerTeamId === providerTeamId && row.expectedCatalogLeagueId === catalogLeagueId))
  const latest = candidates.length ? Math.max(...candidates.map(binding => binding.season)) : null
  const current = candidates.filter(binding => binding.season === latest)
  if (current.length > 1) throw Error("COMPETITION_CLUB_SEASON_AMBIGUOUS")
  return current[0]?.leagueId ?? catalogLeagueId
}

/** Full provider membership is frozen independently of the subset mapped to public catalog clubs. */
export function assertCompetitionTeamContexts(binding: CompetitionIdentity, teams: readonly { team: { id: number; country?: string; national?: boolean } }[]) {
  if (!binding.sourceParticipants) {
    if (teams.some(row => row.team.national !== false || row.team.country !== binding.country.name)) throw Error("COMPETITION_TEAM_CONTEXT_CHANGED")
    return
  }
  const actual = teams.map(row => ({ providerTeamId: row.team.id, country: row.team.country, national: row.team.national })).sort((a,b) => a.providerTeamId-b.providerTeamId)
  const expected = [...binding.sourceParticipants].sort((a,b) => a.providerTeamId-b.providerTeamId)
  if (expected.some(row => row.national !== false || !row.country) || new Set(expected.map(row => row.providerTeamId)).size !== expected.length || competitionHash(actual) !== competitionHash(expected)) throw Error("COMPETITION_TEAM_CONTEXT_CHANGED")
}
