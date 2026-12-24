import bindings from "./data/clubCompetitionIdentities.json"
import { competitionHash } from "./clubCompetitionIntegrity"

export type CompetitionIdentity = typeof bindings[number] & { sourceParticipants?: readonly { providerTeamId: number; country: string; national: boolean }[]; allowCurrentAfterSeasonEnd?: boolean }
const supersededIdentityIds = new Set(["api-football-323-2026-real-v1", "api-football-307-2026-real-v1", "api-football-88-2026-real-v1", "api-football-141-2026-real-v1", "api-football-42-2026-real-v1", "api-football-80-2026-real-v1", "api-football-179-2026-real-v1", "api-football-218-2026-real-v1"])
export type IdentityClub = { id: string; slug: string; apiFootballId: number | null; leagueId?: string; externalId?: string | null }
export function approvedCompetitionIdentity(leagueId: string, providerLeagueId: number, season: number, historicalId?: string): CompetitionIdentity | null {
  const matches = bindings.filter(row => row.leagueId === leagueId && row.providerLeagueId === providerLeagueId && row.season === season && row.domain === "REAL_COMPETITION_SEASON" && (historicalId ? row.id === historicalId : !supersededIdentityIds.has(row.id)))
  if (matches.length > 1) throw Error("COMPETITION_IDENTITY_AMBIGUOUS")
  return matches[0] ?? null
}
export function sameCompetitionClub(binding: CompetitionIdentity, club: IdentityClub) {
  return binding.members.some(member => member.clubId === club.id && member.slug === club.slug && member.providerTeamId === club.apiFootballId && member.expectedCatalogLeagueId === club.leagueId && member.eaClubId === club.externalId)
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
  const candidates = bindings.filter(binding => !supersededIdentityIds.has(binding.id) && binding.seasonStart <= day && (day <= binding.seasonEnd || ('allowCurrentAfterSeasonEnd' in binding && binding.allowCurrentAfterSeasonEnd === true)) && binding.members.some(row => row.clubId === clubId && row.providerTeamId === providerTeamId && row.expectedCatalogLeagueId === catalogLeagueId))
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
