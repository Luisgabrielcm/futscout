import { formatCurrency } from "../utils/formatCurrency"
import type { ManualEconomic } from "../services/adminEconomic.server"
import type { ResearchEconomic } from "../services/researchEconomicRead.server"
import type { ClausePayload } from "./adminEconomic"
import type { ResearchContract } from "./researchEconomic"
import { formatResearchContract } from "./researchContractPresentation"
import type { ClubContexts } from "./clubContexts"
import type { JointTransferViews } from "./jointTransferContexts"

export type PublicEconomicOverlay = { contract?: ResearchContract; clause?: ClausePayload }

type MembershipEvidence = {
  transferContexts?: {
    game?:Pick<NonNullable<JointTransferViews['game']>,'clubState'|'playingClub'|'displayContext'>|null
    real?:Pick<NonNullable<JointTransferViews['real']>,'clubState'|'playingClub'>|null
    gameEconomicsZero?:boolean
  }
  clubContexts?: ClubContexts
  transferContext?: "GAME" | "REAL"
  gameRosterMembership?: "NG_FA" | "CLUB"
}

export function confirmedEconomicFreeAgent(player: MembershipEvidence, context = player.transferContext ?? "GAME"): boolean {
  if (context === "REAL") {
    const real = player.transferContexts?.real
    if (real) return real.clubState === "FREE_AGENT" && real.playingClub === null
    return player.clubContexts?.real?.status === "FREE_AGENT" && player.clubContexts.real.club === null
  }
  if (player.gameRosterMembership) return player.gameRosterMembership === "NG_FA"
  const game = player.transferContexts?.game
  if (game) return game.clubState === "FREE_AGENT" && game.playingClub === null
  return player.clubContexts?.game.status === "NG_FA" && player.clubContexts.game.club === null
}

export function freeAgentContractLabel(locale: "pt" | "en"): string {
  return locale === "pt" ? "Sem contrato de clube" : "No club contract"
}

/** Display policy only. A REAL free agent can still have a GAME club. */
export function zeroGameSalary(player: MembershipEvidence & { gameSalaryZero?: boolean }, context = player.transferContext ?? "GAME"): boolean {
  if (context !== "GAME") return false
  if (player.gameRosterMembership === "CLUB") return false
  if (player.gameSalaryZero === true || zeroGameFreeAgentEconomics(player, context)) return true
  const views = player.transferContexts
  if (views?.game && ["NOT_IN_SQUAD", "RETIRED"].includes(views.game.clubState)) return true
  return views?.real?.clubState === "RETIRED" || player.clubContexts?.real?.status === "RETIRED"
}

export function zeroGameFreeAgentEconomics(player: MembershipEvidence, context = player.transferContext ?? "GAME"): boolean {
  if (context !== "GAME" || player.gameRosterMembership === "CLUB") return false
  if (confirmedEconomicFreeAgent(player, context)) return true
  const views = player.transferContexts
  if (typeof views?.gameEconomicsZero === "boolean") return views.gameEconomicsZero
  return views?.game?.displayContext === "FUTSCOUT_PROJECTED" && views.game.clubState === "NOT_IN_SQUAD" && views.game.playingClub === null
}

export function publicEconomicOverlay(manual: ManualEconomic | undefined, research: ResearchEconomic | undefined): PublicEconomicOverlay {
  return {
    contract: manual?.contract ? manual.contract.until ? { until: manual.contract.until, precision: "DAY" } : undefined : research?.contract,
    clause: manual?.clause ?? research?.clause,
  }
}

export function publicContractUntil(overlay: PublicEconomicOverlay | undefined, locale: "pt" | "en") {
  return overlay?.contract ? formatResearchContract(overlay.contract, locale) : "—"
}

export function publicClause(overlay: PublicEconomicOverlay | undefined, locale: "pt" | "en") {
  const clause = overlay?.clause
  if (clause?.status === "YES" && clause.amount && clause.currency)
    return formatCurrency(Number(clause.amount), locale, clause.currency)
  return clause?.status === "NO" ? locale === "pt" ? "Sem cláusula" : "No clause" : "—"
}
