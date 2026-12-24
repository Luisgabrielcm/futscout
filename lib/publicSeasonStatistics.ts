import type { RealStatisticView } from "./realStatistics"

const displayFields = [
  "substituteIn", "substituteOut", "benchAppearances", "dribbledPast", "penaltiesWon", "penaltiesCommitted", "aggregationKey", "scopeKind", "rating", "position", "observedAt", "coverage", "saves", "goalsConceded", "penaltiesSaved", "blocks", "yellowRedCards", "penaltiesScored", "penaltiesMissed",
  "id", "season", "apiTeamId", "apiLeagueId", "teamName", "competitionName",
  "appearances", "goals", "assists", "yellowCards", "redCards", "tackles", "minutes",
  "lineups", "shots", "shotsOnTarget", "passes", "keyPasses", "interceptions",
  "duels", "duelsWon", "dribbles", "dribblesSuccess", "foulsDrawn", "foulsCommitted",
] as const satisfies readonly (keyof RealStatisticView)[]

type Fields = (typeof displayFields)[number]
export type PublicSeasonStatistic = Pick<RealStatisticView, Exclude<Fields,"position"|"observedAt"|"coverage">> & Partial<Pick<RealStatisticView,"position"|"observedAt"|"coverage">>

export function publicSeasonStatistics(rows: readonly RealStatisticView[]): PublicSeasonStatistic[] {
  return rows.map(row => Object.fromEntries(displayFields.map(field => [field, row[field]])) as PublicSeasonStatistic)
}
