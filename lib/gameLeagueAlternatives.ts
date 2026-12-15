import sources from './gameLeagueAlternatives.json'
// Exact internal league identities. No name matching or reassignment of Game competitions.
export function gameLeagueAlternative(leagueId?: string | null, hasExistingReference = false) {
  return hasExistingReference || !leagueId ? undefined : sources.find(row => row.leagueId === leagueId)
}
