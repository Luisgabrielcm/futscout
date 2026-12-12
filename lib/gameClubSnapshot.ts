import { canonicalJson, validateClubContexts, type RosterReference } from "./clubContexts"
import { validateLoanObservation } from "./jointTransferLoanSync"
import type { BoundMembership, JointTransferPayload } from "./jointTransferContexts"

/** A selected squad changes GAME membership without replacing REAL or the original EA observation. */
export type GameClubSnapshot = {
  version: 1; snapshot: RosterReference; evidenceHash: string
  nativeTeamIds: string[]; nativeClubTeamIds: string[]
  membership: BoundMembership
  economicsZeroBefore: boolean
  /** Exact-ID absence in this selected file, never a global availability or licensing claim. */
  absence?: { eaPlayerId: string; snapshotHash: string; matchedBy: "EA_ID"; playerFound: false }
  /** Explicit selection of a separately validated projection; the native observation remains immutable. */
  projectionSelected?: true
}

export function validateGameClubSnapshot(payload: JointTransferPayload) {
  const selected = payload.gameClubSnapshot
  if (!selected) return
  if (selected.projectionSelected !== undefined && (selected.projectionSelected !== true ||
      payload.jointTransfer.futscoutProjection?.version !== 3 ||
      payload.jointTransfer.futscoutProjection.status !== "READY" ||
      !payload.jointTransfer.futscoutProjection.membership))
    throw new Error("GAME_CLUB_SNAPSHOT_PROJECTION_SELECTION_INVALID")
  const m = selected.membership
  const absent = m.state === "NOT_IN_SQUAD"
  if (absent) {
    const proof = selected.absence, snapshot = selected.snapshot
    if (!proof || proof.eaPlayerId !== payload.eaPlayerId || proof.matchedBy !== "EA_ID" || proof.playerFound !== false ||
        proof.snapshotHash !== snapshot.contentHash || snapshot.origin !== "GAME_SQUAD_FILE" ||
        !snapshot.platform || !snapshot.gameBuild || !snapshot.rosterVersion || selected.projectionSelected ||
        m.club || m.parentClub || m.loan || selected.nativeTeamIds.length || selected.nativeClubTeamIds.length)
      throw new Error("GAME_CLUB_SNAPSHOT_ABSENCE_EVIDENCE_REQUIRED")
  } else if (selected.absence !== undefined) throw new Error("GAME_CLUB_SNAPSHOT_ABSENCE_STATE_REQUIRED")
  if (selected.version !== 1 || typeof selected.economicsZeroBefore !== "boolean" || m.context !== "GAME" ||
      !["CLUB", "FREE_AGENT", "NOT_IN_SQUAD"].includes(m.state) || (m.state === "CLUB") !== (m.club !== null) ||
      canonicalJson(m.nationalTeams) !== canonicalJson(payload.jointTransfer.game.nationalTeams) ||
      m.nationalCoverage !== payload.jointTransfer.game.nationalCoverage) throw new Error("GAME_CLUB_SNAPSHOT_INVALID")
  validateClubContexts({ eaPlayerId: payload.eaPlayerId, real: null, game: {
    status: m.state === "CLUB" ? "CLUB" : absent ? "UNKNOWN" : "NG_FA", club: m.club ? { eaId: m.club.eaId!, name: m.club.name } : null,
    nativeTeamIds: selected.nativeTeamIds, nativeClubTeamIds: selected.nativeClubTeamIds,
    snapshot: selected.snapshot, authenticity: payload.game.authenticity, evidenceHash: selected.evidenceHash,
  } }, payload.eaPlayerId)
  for (const c of [m.club, m.parentClub]) if (c && (!c.id || !c.name || !c.eaId || !/^\d+$/.test(c.eaId) || c.eaId === "111592"))
    throw new Error("GAME_CLUB_SNAPSHOT_BINDING_INVALID")
  if (!m.loan && m.parentClub) throw new Error("GAME_CLUB_SNAPSHOT_PARENT_WITHOUT_LOAN")
  if (m.loan) {
    validateLoanObservation(m.loan)
    if (m.loan.eaId !== payload.eaPlayerId || m.loan.context !== "GAME" || m.loan.state !== "ACTIVE_IN_SNAPSHOT" ||
        !m.club || !m.parentClub || m.loan.playingClub.id !== m.club.eaId || m.loan.parentClub.id !== m.parentClub.eaId ||
        m.loan.evidence.snapshot?.contentHash !== selected.snapshot.contentHash)
      throw new Error("GAME_CLUB_SNAPSHOT_LOAN_INVALID")
  }
}
