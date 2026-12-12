import type { JointTransferViews, BoundClub } from "./jointTransferContexts"
import type { PlayerPosition } from "../types/player"

// EA SPORTS FC 27 PC64 MAIN, Squads 1199. Source and raw columns are recorded
// in docs/fc27-team-fields-1199.md. These are per-team roster assignments.
const version = "1199"
const contentHash = "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864"
type Assignment = { shirt: number; position: PlayerPosition }
type Evidence = Record<"club" | "national", Record<string, Assignment>>
const rows: Record<string, Evidence> = {
  "209331": { club: { "436": { shirt: 10, position: "MD" } }, national: { "111130": { shirt: 10, position: "MEI" } } },
  "231747": { club: { "243": { shirt: 10, position: "ATA" } }, national: { "1335": { shirt: 10, position: "ATA" } } },
}

export function gameTeamAssignment(game: JointTransferViews["game"] | undefined, context: keyof Evidence, teamId?: string) {
  if (game?.fieldShirts && !game.teamAssignments && teamId) {
    const evidence = game.fieldShirts
    const current = context === "club" ? game.clubState === "CLUB" && (game.playingClub as BoundClub | null)?.eaId === teamId : game.nationalTeams.some(t => t.eaTeamId === teamId)
    const entries = evidence[context].filter(row => row.teamId === teamId)
    if (current && evidence.eaPlayerId === game.eaId && evidence.snapshotHash === contentHash && evidence.rosterVersion === version && entries.length === 1 && Number.isInteger(entries[0].shirt) && entries[0].shirt! >= 1 && entries[0].shirt! <= 99) return { shirt: entries[0].shirt!, position: undefined }
    return undefined
  }
  const snapshot = game?.evidence?.snapshot
  if (!game || game.displayContext !== "GAME" || snapshot?.version !== version ||
      snapshot.contentHash !== contentHash || !teamId) return undefined
  const matches = context === "club" ? game.clubState === "CLUB" && (game.playingClub as BoundClub | null)?.eaId === teamId
    : game.nationalTeams.some(team => team.eaTeamId === teamId)
  if (!matches) return undefined
  const proof = game.teamAssignments
  if (proof) {
    if (proof.eaPlayerId !== game.eaId || proof.rosterVersion !== version || proof.snapshotHash !== contentHash) return undefined
    const entries = proof[context].filter(row => row.teamId === teamId)
    if (entries.length !== 1) return undefined
    const entry = entries[0]
    const shirt = Number.isInteger(entry.shirt) && entry.shirt! >= 1 && entry.shirt! <= 99 ? entry.shirt! : undefined
    const position = entry.position ?? undefined
    return shirt !== undefined || position !== undefined ? { shirt, position } : undefined
  }
  return rows[game.eaId]?.[context][teamId]
}
