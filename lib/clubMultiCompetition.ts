import type { FixtureRow, StandingGroup } from "./clubCompetitionSnapshot"

export type ClubCompetition = {
  providerLeagueId: number
  season: number
  name: string
  type: "League" | "Cup"
  fetchedAt: Date
  fixtures: readonly FixtureRow[]
  standings?: readonly StandingGroup[]
}

export type ClubMatch = FixtureRow & {
  competitionId: number
  competitionName: string
  competitionSeason: number
  competitionType: "League" | "Cup"
}

/** Combine only independently verified competition snapshots; never infer future cup ties. */
export function clubSchedule(teamId: number, competitions: readonly ClubCompetition[]): ClubMatch[] {
  if (!Number.isSafeInteger(teamId) || teamId <= 0) throw Error("CLUB_TEAM_ID_INVALID")
  const competitionKeys = new Set<string>(), matchIds = new Set<number>()
  const matches: ClubMatch[] = []
  for (const competition of competitions) {
    const key = `${competition.providerLeagueId}:${competition.season}`
    if (!Number.isSafeInteger(competition.providerLeagueId) || competition.providerLeagueId <= 0 ||
        !Number.isSafeInteger(competition.season) || competition.season < 2000 ||
        !competition.name.trim() || !Number.isFinite(competition.fetchedAt.getTime()) ||
        competitionKeys.has(key)) throw Error("CLUB_COMPETITION_INVALID")
    competitionKeys.add(key)
    for (const row of competition.fixtures) {
      if (!Number.isSafeInteger(row.id) || row.id <= 0 || matchIds.has(row.id) ||
          (row.homeId !== teamId && row.awayId !== teamId) ||
          row.isHome !== (row.homeId === teamId)) throw Error("CLUB_FIXTURE_IDENTITY_INVALID")
      matchIds.add(row.id)
      matches.push({ ...row, competitionId: competition.providerLeagueId,
        competitionName: competition.name, competitionSeason: competition.season,
        competitionType: competition.type })
    }
  }
  return matches.sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id - b.id)
}

/** A known tie is a schedule fact, not proof that the club has qualified. */
export function reportedCupStage(matches: readonly ClubMatch[], competitionId: number) {
  const cup = matches.filter(row => row.competitionId === competitionId && row.competitionType === "Cup")
  const live = cup.find(row => ["1H", "HT", "2H", "ET", "BT", "P", "SUSP", "INT", "LIVE"].includes(row.status))
  if (live) return { label: live.round, kind: "IN_PROGRESS" as const }
  const upcoming = cup.find(row => ["TBD", "NS", "PST"].includes(row.status))
  if (upcoming) return { label: upcoming.round, kind: "NEXT_REPORTED" as const }
  const last = [...cup].reverse().find(row => row.round && ["FT", "AET", "PEN", "AWD", "WO"].includes(row.status))
  return last ? { label: last.round, kind: "LAST_REPORTED" as const } : null
}

/** European league phases may have a table even when the provider labels the event Cup. */
export function competitionView(competition: ClubCompetition, matches: readonly ClubMatch[]) {
  if (competition.standings?.length) return { kind: "STANDINGS" as const, groups: competition.standings }
  if (competition.type === "Cup") {
    const stage = reportedCupStage(matches, competition.providerLeagueId)
    if (stage) return { kind: "CUP_STAGE" as const, stage }
  }
  return { kind: "UNAVAILABLE" as const }
}
