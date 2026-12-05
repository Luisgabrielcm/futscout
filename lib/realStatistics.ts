import{readRealStatisticEvidence}from'./realStatisticEvidence'
/** Public projection: deliberately excludes metrics with unresolved units. */
export type RealStatisticRow = {
  evidenceVerified?:boolean
  id: string
  season: number
  apiTeamId: number | null
  apiLeagueId: number | null
  teamName: string
  competitionName: string
  position: string | null
  appearances: number | null
  minutes: number | null
  goals: number | null
  assists: number | null
  lineups?:number|null;shots?:number|null;shotsOnTarget?:number|null;passes?:number|null;keyPasses?:number|null;tackles?:number|null;interceptions?:number|null;duels?:number|null;duelsWon?:number|null;dribbles?:number|null;dribblesSuccess?:number|null;foulsDrawn?:number|null;foulsCommitted?:number|null;yellowCards?:number|null;redCards?:number|null
}

export type RealStatisticView = RealStatisticRow & {
  source: "API-Football"
  observedAt: string | null
  coverage: "unknown" | "partial"
}

const count = (value: number | null) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null

/** Legacy updatedAt is intentionally not accepted as collection provenance. */
export function projectRealStatistics(rows: RealStatisticRow[]): RealStatisticView[] {
  return rows.map(row => {const evidence=row.evidenceVerified===true?readRealStatisticEvidence(row.id):null;return ({
    id: row.id, season: row.season, apiTeamId: row.apiTeamId, apiLeagueId: row.apiLeagueId,
    teamName: row.teamName, competitionName: row.competitionName, position: row.position,
    appearances: count(row.appearances), minutes: count(row.minutes),
    goals: count(row.goals), assists: count(row.assists),
    source: "API-Football", observedAt: evidence?.observedAt??null, coverage: evidence?.coverage??"unknown",
    ...(evidence?Object.fromEntries((['lineups','shots','shotsOnTarget','passes','keyPasses','tackles','interceptions','duels','duelsWon','dribbles','dribblesSuccess','foulsDrawn','foulsCommitted','yellowCards','redCards'] as const).map(k=>[k,count(row[k]??null)])):{}),
  })})
}

export function statisticsForSeason(rows: RealStatisticView[], season: number) {
  return rows.filter(row => row.season === season)
}
