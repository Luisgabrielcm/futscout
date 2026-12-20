import type { RealStatisticView } from "./realStatistics"

const displayFields = [
  "id", "season", "apiTeamId", "apiLeagueId", "teamName", "competitionName",
  "appearances", "goals", "assists", "yellowCards", "redCards", "tackles", "minutes",
  "lineups", "shots", "shotsOnTarget", "passes", "keyPasses", "interceptions",
  "duels", "duelsWon", "dribbles", "dribblesSuccess", "foulsDrawn", "foulsCommitted",
] as const satisfies readonly (keyof RealStatisticView)[]

export type PublicSeasonStatistic = Pick<RealStatisticView, (typeof displayFields)[number]>

export function publicSeasonStatistics(rows: readonly RealStatisticView[]): PublicSeasonStatistic[] {
  return rows.map(row => Object.fromEntries(displayFields.map(field => [field, row[field]])) as PublicSeasonStatistic)
}
