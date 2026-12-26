import type { SelectedPlayer } from "../types/playerSelection"
import type { ScoutContext } from "./scoutWorkspace"
import { confirmedEconomicFreeAgent, zeroGameSalary } from "./publicEconomicOverlay"
import { wagePresentation } from "./wagePublication"
import { withoutWeeklyUnit } from "./playerCareerPresentation"
import { formatCompactCurrency } from "../utils/formatCurrency"

export type CandidateMoney = { value: string; estimated: boolean; gameReference: boolean }
export type SquadCandidatePresentation = {
  context: ScoutContext
  club: string
  market: CandidateMoney | null
  salary: CandidateMoney | null
  contract?: { value: string; gameReference: boolean } | null
  clause: { state: "VALUE"; money: CandidateMoney } | { state: "NONE" | "UNKNOWN" }
}
type CandidateInput = Partial<Pick<SelectedPlayer, "id" | "careerEconomicCells" | "wage" | "marketValue" | "marketCurrency" | "economicMarketValue" | "gameMarketReference" | "reviewedRealMarket" | "transferContexts" | "clubContexts" | "gameRosterMembership" | "gameSalaryZero" | "eaAvailability">> & {
  club?: string | { name: string } | null
}

// A display-only projection of the shared catalogue/member reads. No evidence,
// provider metadata, calculations or planning costs cross the client boundary.
export function squadCandidatePresentation(player: CandidateInput, locale: "pt" | "en", context: ScoutContext): SquadCandidatePresentation {
  const en = locale === "en", free = confirmedEconomicFreeAgent(player, context)
  const membership = context === "REAL" ? player.transferContexts?.real : player.transferContexts?.game
  const club = typeof player.club === "string" ? player.club : player.club?.name
  const clubLabel = context === "GAME" && player.eaAvailability ? club : membership?.clubLabel
  const money = (value: string | undefined, source = "", estimated = false): CandidateMoney | null => !value || value === "—" ? null : ({
    value: formatCompactCurrency(value, locale),
    estimated: estimated || /estimad|estimat|simula/i.test(source),
    gameReference: /referência do jogo|game reference|not a verified real contract|não é contrato real/i.test(source),
  })
  const reference = context === "GAME" ? player.gameMarketReference : player.reviewedRealMarket
  const market = free ? money(formatCompactCurrency(0, locale)) : player.marketValue != null
    ? money(formatCompactCurrency(player.marketValue, locale, player.marketCurrency ?? "EUR"), "", player.economicMarketValue?.provider === "FUTSCOUT_VALUE")
    : money(reference?.value, reference?.source)
  const salaryCell = player.careerEconomicCells?.salary
  const published = player.id ? wagePresentation(player.wage, player.id, locale) : null
  const zero = free || !salaryCell && zeroGameSalary(player, context)
  const salaryValue = salaryCell?.value ?? published?.value
  const nonWeekly = /\/\s*(year|month|ano|mês)|per (year|month)/i.test(salaryValue ?? "")
  const salary = zero ? money(formatCompactCurrency(0, locale)) : nonWeekly ? null : money(
    withoutWeeklyUnit(salaryValue), salaryCell?.source ?? published?.title ?? "")
  const clauseCell = player.careerEconomicCells?.clause
  const contractCell = player.careerEconomicCells?.contract
  const contract = contractCell?.value?.trim()
  const value = clauseCell?.value?.trim()
  // Only the shared reader's explicit negative is absence. A zero, blank or
  // reported clause without a value never implies that there is no clause.
  const explicitNo = value === "Sem cláusula" || value === "No clause"
  const amount = value && /^(?:[A-Z]{3}|[A-Z]{0,2}\$|[€£¥])\s*\d/.test(value)
    && Number(value.replace(/[^\d]/g, "")) > 0 ? money(value, clauseCell?.source) : null
  return { context, club: free ? (en ? "Free agent" : "Agente livre") : clubLabel ?? club ?? (en ? "Club not informed" : "Clube não informado"),
    market, salary, contract: contract && contract !== "—" ? { value: contract,
      gameReference: /referência do jogo|game reference|not a verified real contract|não é contrato real/i.test(contractCell?.source ?? "") } : null,
    clause: explicitNo ? { state: "NONE" } : amount ? { state: "VALUE", money: amount } : { state: "UNKNOWN" } }
}
