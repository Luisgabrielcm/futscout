import { createHash } from "node:crypto"
import { canonicalJson } from "./clubContexts"
import type { JointTransferPayload, TeamAssignment1199 } from "./jointTransferContexts"
import type { LoanPresentation } from "./jointTransferLoanSync"
export const shirtSnapshot1199 = "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864"
export type NativeShirtRow = Record<string, number> & { playerid: number; teamid: number; jerseynumber: number; position: number }
export type GameShirtEvidence1199 = { version: 1; eaId: string; snapshotHash: string; rosterVersion: "1199"; platform: "PC64 MAIN";
  gameFrameHash: string; observedAt: string; evidenceHash: string; club: NativeShirtRow[]; national: NativeShirtRow[] }
const digest = (value: unknown) => createHash("sha256").update(canonicalJson(value)).digest("hex")
export function gameShirtFrameHash(payload: JointTransferPayload) {
  return digest({ eaId: payload.eaPlayerId, game: payload.game, membership: payload.jointTransfer.game,
    selected: payload.gameClubSnapshot ?? null, projection: payload.jointTransfer.futscoutProjection ?? null })
}
export function shirtEvidenceHash(value: Omit<GameShirtEvidence1199, "evidenceHash">) { return digest(value) }
export function validateGameShirtEvidence(payload: JointTransferPayload) {
  const value = payload.gameShirtEvidence1199
  if (!value) return
  const { evidenceHash, ...content } = value
  if (value.version !== 1 || value.eaId !== payload.eaPlayerId || value.snapshotHash !== shirtSnapshot1199 ||
      value.rosterVersion !== "1199" || value.platform !== "PC64 MAIN" || !Number.isFinite(Date.parse(value.observedAt)) ||
      value.gameFrameHash !== gameShirtFrameHash(payload) || evidenceHash !== shirtEvidenceHash(content) || payload.gameTeamAssignments ||
      !Array.isArray(value.club) || !Array.isArray(value.national) || value.club.length > 1 || !value.club.length && !value.national.length)
    throw Error("GAME_SHIRT_EVIDENCE_INVALID")
  for (const rows of [value.club, value.national]) {
    if (new Set(rows.map(row => row.teamid)).size !== rows.length || rows.some(row => String(row.playerid) !== value.eaId ||
        !Number.isSafeInteger(row.teamid) || row.teamid <= 0 || row.teamid === 111592 ||
        !Number.isInteger(row.jerseynumber) || row.jerseynumber < 1 || row.jerseynumber > 99 || !Number.isInteger(row.position)))
      throw Error("GAME_SHIRT_ROW_INVALID")
  }
}
/** Source is specific to this field. It does not replace or confirm any loan or national membership. */
export function verifiedGameShirts(payload: JointTransferPayload, game: LoanPresentation | null) {
  const proof = payload.gameShirtEvidence1199
  if (!proof || !game || proof.gameFrameHash !== gameShirtFrameHash(payload)) return undefined
  validateGameShirtEvidence(payload)
  const club = game.playingClub as { eaId?: string } | null
  if (proof.club.some(row => String(row.teamid) !== club?.eaId || game.clubState !== "CLUB") ||
      proof.national.some(row => !game.nationalTeams.some(team => team.eaTeamId === String(row.teamid))))
    throw Error("GAME_SHIRT_ACTIVE_TEAM_CHANGED")
  const map = (row: NativeShirtRow): TeamAssignment1199 => ({ teamId: String(row.teamid), shirt: row.jerseynumber,
    position: null, rawPosition: row.position, positionReason: "POSITION_NOT_IN_SCOPE" })
  return { version: 1 as const, eaPlayerId: proof.eaId, snapshotId: "field-observation:1199", snapshotHash: proof.snapshotHash,
    rosterVersion: proof.rosterVersion, club: proof.club.map(map), national: proof.national.map(map) }
}
export function isShirtOnlyAddition(before: JointTransferPayload, after: JointTransferPayload) {
  if (before.gameShirtEvidence1199 || !after.gameShirtEvidence1199) return false
  validateGameShirtEvidence(after)
  const without = structuredClone(after); delete without.gameShirtEvidence1199
  return canonicalJson(before) === canonicalJson(without)
}
