import bindings from "../lib/official1199ShirtClubBindings.json"
import { gameShirtFrameHash, shirtSnapshot1199, validateGameShirtEvidence } from "../lib/gameShirtEvidence1199"
import type { BoundClub, JointTransferPayload } from "../lib/jointTransferContexts"

type Rule = typeof bindings[number]
type Actual = { id: string; externalId: string | null; name: string; slug: string | null; league: { id: string; name: string; slug: string | null } }
type Scope = { playerEaId: string; context: string; snapshotHash: string; gameFrameHash: string }
/** Exact, player-specific import rule. Never used by public or REAL identity matching. */
export function exactShirtClubRuleMatches(rule: Rule, scope: Scope, observed: BoundClub, actual: Actual) {
  return scope.context === "GAME" && rule.context === "GAME" && rule.decision === "CONFIRMED" &&
    rule.playerEaId === scope.playerEaId && rule.snapshotHash === shirtSnapshot1199 && rule.snapshotHash === scope.snapshotHash &&
    rule.gameFrameHash === scope.gameFrameHash && rule.teamEaId === observed.eaId && rule.teamEaId === actual.externalId &&
    rule.clubId === observed.id && rule.clubId === actual.id && rule.slug === observed.slug && rule.slug === actual.slug &&
    rule.squadName === observed.name && rule.registeredName === actual.name &&
    rule.league.id === observed.league?.id && rule.league.id === actual.league.id &&
    rule.league.name === observed.league.name && rule.league.name === actual.league.name &&
    rule.league.slug === observed.league.slug && rule.league.slug === actual.league.slug
}
export function official1199ShirtClubNameMatches(payload: JointTransferPayload, observed: BoundClub, actual: Actual,
  context: string, importer?: string) {
  if (importer !== "OFFICIAL_SQUADS_1199_FIELDS" || context !== "GAME" || !payload.gameShirtEvidence1199) return false
  validateGameShirtEvidence(payload)
  const proof = payload.gameShirtEvidence1199
  return bindings.some(rule => exactShirtClubRuleMatches(rule, { playerEaId: payload.eaPlayerId, context,
    snapshotHash: proof.snapshotHash, gameFrameHash: gameShirtFrameHash(payload) }, observed, actual))
}
