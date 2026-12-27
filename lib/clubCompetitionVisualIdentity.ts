import current from './data/clubCompetitionIdentities.json'
import historical from './data/clubHistoricalCompetitionIdentities.json'
import { sameCompetitionClub, type IdentityClub } from './clubCompetitionIdentity'

const bindings = [...current, ...historical]

/** Edition-scoped, reviewed identities; deliberately independent of the viewed competition.
 * Candidate IDs only: current catalogue identity must still match before use. */
export function competitionVisualCandidates(teamIds: readonly number[], seasons: readonly number[]) {
  const teams = new Set(teamIds), editions = new Set(seasons)
  return bindings.filter(binding => editions.has(binding.season)).flatMap(binding =>
    binding.members.filter(member => teams.has(member.providerTeamId)).map(member => ({ binding, member })))
}

export function verifiedCompetitionVisualClubs(teamIds: readonly number[], seasons: readonly number[], clubs: readonly IdentityClub[]) {
  const byId = new Map(clubs.map(club => [club.id, club]))
  return competitionVisualCandidates(teamIds, seasons).flatMap(({ binding, member }) => {
    const club = byId.get(member.clubId)
    try {
      return club && sameCompetitionClub(binding, club) ? [{ teamId: member.providerTeamId, clubId: club.id }] : []
    } catch {
      // A changed/ambiguous versioned identity never falls back to a name match.
      return []
    }
  })
}

export function competitionVisualTeamIds(competitions: readonly {
  fixtures: readonly { homeId: number; awayId: number }[]
  standings?: readonly { rows: readonly { teamId: number }[] }[]
}[]) {
  return [...new Set(competitions.flatMap(competition => [
    ...competition.fixtures.flatMap(row => [row.homeId, row.awayId]),
    ...(competition.standings ?? []).flatMap(group => group.rows.map(row => row.teamId)),
  ]))].sort((a, b) => a - b)
}
