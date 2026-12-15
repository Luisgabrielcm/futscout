import bindings from "./data/clubCompetitionIdentities.json"
import { competitionHash } from "./clubCompetitionIntegrity"

export type CompetitionIdentity = typeof bindings[number]
export type IdentityClub = { id: string; slug: string; apiFootballId: number | null; leagueId?: string; externalId?: string | null }
export function approvedCompetitionIdentity(leagueId: string, providerLeagueId: number, season: number) {
  const matches = bindings.filter(row => row.leagueId === leagueId && row.providerLeagueId === providerLeagueId && row.season === season && row.domain === "REAL_COMPETITION_SEASON")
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
  const expected = binding.members.map(row => row.providerTeamId).sort((a,b) => a-b)
  if (JSON.stringify([...input.teamIds].sort((a,b) => a-b)) !== JSON.stringify(expected)) throw Error("COMPETITION_PARTICIPANTS_CHANGED")
  if (input.clubs.length !== binding.members.length || input.clubs.some(club => !sameCompetitionClub(binding, club))) throw Error("COMPETITION_CLUB_BINDING_CHANGED")
  return { id: binding.id, hash: competitionHash(binding) }
}
export function competitionIdentityByRef(ref?: { id: string; hash: string } | null) {
  if (!ref) return null
  const binding = bindings.find(row => row.id === ref.id)
  if (!binding || competitionHash(binding) !== ref.hash) throw Error("COMPETITION_IDENTITY_VERSION_CHANGED")
  return binding
}
export function realCompetitionLeagueForClub(clubId: string, providerTeamId: number, catalogLeagueId: string, now = new Date()) {
  const day = now.toISOString().slice(0,10)
  const candidates = bindings.filter(binding => binding.seasonStart <= day && day <= binding.seasonEnd && binding.members.some(row => row.clubId === clubId && row.providerTeamId === providerTeamId && row.expectedCatalogLeagueId === catalogLeagueId))
  if (candidates.length > 1) throw Error("COMPETITION_CLUB_SEASON_AMBIGUOUS")
  return candidates[0]?.leagueId ?? catalogLeagueId
}
