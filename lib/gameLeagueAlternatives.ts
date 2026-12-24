import sources from './gameLeagueAlternatives.json'
// Exact internal league identities. No name matching or reassignment of Game competitions.
export function gameLeagueAlternative(leagueId?: string | null, hasExistingReference = false) {
  return hasExistingReference || !leagueId ? undefined : sources.find(row => row.leagueId === leagueId)
}

// The Bolivia mark is additionally authorized for the public league directory/detail.
// Other alternatives retain their existing Game-only delivery scope.
export function catalogLeagueAlternative(leagueId?: string | null, hasExistingReference = false) {
  return leagueId === "1d38344f-6be3-4e93-81c1-074ea2d90738" ? gameLeagueAlternative(leagueId, hasExistingReference) : undefined
}
