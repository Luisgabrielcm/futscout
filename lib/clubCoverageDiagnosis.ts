import { competitionFresh } from "./clubCompetitionIntegrity"

export type CoverageEvidence = {
  teamId: number | null
  verifiedLeagueId: number | null
  publicationId: string | null
  memberTeamId: number | null
  fetchedAt: string | null
  seasonStart: string | null
  seasonEnd: string | null
  editionState: string | null
  allowAfterSeasonEnd: boolean
  readable: boolean
}

/** A pointer is never treated as public coverage until the full reader succeeds. */
export function clubCoverageDiagnosis(row: CoverageEvidence, now: Date): string {
  if (!row.teamId) return "TEAM_ID_MISSING"
  if (!row.verifiedLeagueId) return "LEAGUE_ID_UNVERIFIED"
  if (!row.publicationId) return "PUBLICATION_NOT_SELECTED"
  if (row.memberTeamId !== row.teamId) return "CLUB_NOT_IN_SELECTED_EDITION"
  if (!row.fetchedAt || !competitionFresh(new Date(row.fetchedAt), now)) return "SNAPSHOT_STALE_OR_INVALID"
  const day = now.toISOString().slice(0, 10)
  if (!row.seasonStart || !row.seasonEnd || day < row.seasonStart ||
      (day > row.seasonEnd && !(row.editionState === "SOURCE_CURRENT_AFTER_SCHEDULED_END" && row.allowAfterSeasonEnd))) {
    return "EDITION_NOT_CURRENT"
  }
  return row.readable ? "READABLE" : "READER_REJECTED_REVIEW"
}

/** Private batches accept the catalog's versioned Real IDs as well as CUIDs. */
export function parseClubDiagnosisIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length || value.length > 100 ||
      value.some(id => typeof id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) ||
      new Set(value).size !== value.length) throw Error("CLUB_DIAGNOSIS_IDS_INVALID")
  return value as string[]
}