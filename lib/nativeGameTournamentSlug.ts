import nativeCompetitions from './fc27NativeCompetitionVisuals.json'

const tournamentSlugs = new Set(nativeCompetitions.filter(row => row.isTournament).map(row => row.slug))

export function isNativeGameTournament(slug: string) {
  return tournamentSlugs.has(slug)
}
