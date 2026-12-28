import { gameCareerLeagues } from "./gameCareerClubDirectory"
import type { SelectedEaCatalog } from "./selectedEaCatalog.server"

// Identity rows are reused from the versioned EA league/team membership audit,
// introduced in 0d673c6c83761c71938ca3c1da097d30ded02ae9. Club-only groups
// (Brazil/CONMEBOL and Rest of World) are deliberately not league evidence.
export const eaLeagueDirectoryEvidence = {
  edition: "FC27",
  version: "1202",
  snapshotId: "1b39c9734014fd54daac0ffd33fa0a73950d2bc2f50f08e2749524fe7914d973",
  sourceSha256: "970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1",
} as const

type Snapshot = Pick<SelectedEaCatalog, "edition" | "version" | "snapshotId" | "sourceSha256"> | null

export function eligibleEaDirectoryLeagues(snapshot: Snapshot) {
  if (!snapshot || Object.entries(eaLeagueDirectoryEvidence).some(([key, value]) =>
    snapshot[key as keyof NonNullable<Snapshot>] !== value)) return []
  return gameCareerLeagues(snapshot)
}

// Exact local identity plus canonical slug; a renamed/rebound ID is not silently
// adopted. Names, current club membership and Real competitions cannot admit it.
export function eaDirectoryLeagueIdentityWhere(snapshot: Snapshot) {
  return { OR: eligibleEaDirectoryLeagues(snapshot).map(({ id, slug }) => ({ id, slug })) }
}
