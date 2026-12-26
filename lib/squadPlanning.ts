import type { Squad } from "./squadBuilder"
import type { SelectedPlayer } from "../types/playerSelection"

export const SQUAD_CURRENCIES = ["EUR", "USD", "GBP", "BRL"] as const
export type SquadCurrency = typeof SQUAD_CURRENCIES[number]
export type SquadMoney = { amount: number; currency: SquadCurrency }
export const SQUAD_PLAN_KINDS = ["KEEP", "BUY", "SELL", "LOAN_IN", "LOAN_OUT"] as const
export type SquadPlan = { kind: typeof SQUAD_PLAN_KINDS[number]; fee: SquadMoney | null; wage: SquadMoney | null; loanMonths?: number }
export type SquadMember = Pick<SelectedPlayer, "id" | "slug" | "name" | "position" | "secondaryPosition" | "secondaryPositions" | "baseOverall" | "potential" | "age" | "image" | "club"> & {
  nativeLineupCurrent?: boolean
  fcIq?: import("./squadFcIq").SquadFcIq
  market: SquadMoney | null
  weeklyWage: SquadMoney | null
  loanSalaryUnknown?: true
  candidatePresentation?: import("./squadCandidatePresentation").SquadCandidatePresentation
}

export function parseSquadMoney(value: unknown): SquadMoney | null {
  if (!value || typeof value !== "object") return null
  const money = value as Partial<SquadMoney>
  return typeof money.amount === "number" && Number.isFinite(money.amount) && money.amount >= 0 && money.amount <= 1e12 &&
    SQUAD_CURRENCIES.some(currency => currency === money.currency)
    ? { amount: Math.round(money.amount * 100) / 100, currency: money.currency! } : null
}

export function parseSquadPlans(value: unknown, slugs: readonly string[]): Record<string, SquadPlan> {
  if (!value || typeof value !== "object") return {}
  const records = value as Record<string, Partial<SquadPlan>>
  return Object.fromEntries(slugs.flatMap(slug => {
    const plan = records[slug]
    if (!plan || !SQUAD_PLAN_KINDS.some(kind => kind === plan.kind)) return []
    const loan = plan.kind === "LOAN_IN" || plan.kind === "LOAN_OUT"
    return [[slug, { kind: plan.kind!, fee: parseSquadMoney(plan.fee), wage: parseSquadMoney(plan.wage),
      ...(loan && Number.isInteger(plan.loanMonths) && plan.loanMonths! >= 1 && plan.loanMonths! <= 60 ? { loanMonths: plan.loanMonths } : {}) }]]
  }))
}

// Read only the currency and period actually published. Annual/monthly or
// unfamiliar strings remain unavailable for weekly planning.
export function squadPublishedMoney(value: string | undefined, locale: "pt" | "en", weekly = false): SquadMoney | null {
  if (!value) return null
  const text = value.replace(/[\u00a0\u202f]/g, " ").trim()
  const match = /^(EUR|USD|GBP|BRL|US\$|R\$|€|£|\$)\s*([\d.,]+)(?:\s*\/\s*(semana|week))?$/.exec(text)
  if (!match || weekly && !match[3] && /\//.test(text)) return null
  const numberPattern = locale === "pt" ? /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/ : /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/
  if (!numberPattern.test(match[2])) return null
  const symbols: Record<string, SquadCurrency> = { "€": "EUR", "£": "GBP", "US$": "USD", "$": "USD", "R$": "BRL" }
  const amount = Number(locale === "pt" ? match[2].replaceAll(".", "").replace(",", ".") : match[2].replaceAll(",", ""))
  return parseSquadMoney({ amount, currency: symbols[match[1]] ?? match[1] })
}

export function isSquadDeparture(squad: Squad, slug: string) {
  return ["SELL", "LOAN_OUT"].includes(squad.plans?.[slug]?.kind ?? "KEEP")
}

type Totals = Partial<Record<SquadCurrency, number>>
function add(totals: Totals, money: SquadMoney | null, sign = 1) {
  if (money) totals[money.currency] = (totals[money.currency] ?? 0) + money.amount * sign
}
function average(values: (number | null)[], minimum: number, maximum: number) {
  const known = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= minimum && value <= maximum)
  return { value: known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null, known: known.length }
}

export function summarizeSquad(squad: Squad, members: readonly SquadMember[]) {
  const bySlug = new Map(members.map(player => [player.slug, player]))
  const remaining = squad.players.filter(slug => !isSquadDeparture(squad, slug))
  const projected = remaining.flatMap(slug => bySlug.get(slug) ? [bySlug.get(slug)!] : [])
  const starting = new Set(Object.values(squad.lineup))
  const starters = projected.filter(player => starting.has(player.slug))
  const market: Totals = {}, wages: Totals = {}, spending: Totals = {}, income: Totals = {}, cashflow: Totals = {}
  let marketKnown = 0, wagesKnown = 0, feesMissing = 0, loanWagesMissing = 0
  for (const slug of squad.players) {
    const plan = squad.plans?.[slug]
    if (plan && plan.kind !== "KEEP") {
      const incoming = plan.kind === "SELL" || plan.kind === "LOAN_OUT"
      if (!plan.fee) feesMissing++
      add(incoming ? income : spending, plan.fee)
      add(cashflow, plan.fee, incoming ? 1 : -1)
    }
    if (isSquadDeparture(squad, slug)) {
      if (plan?.kind === "LOAN_OUT") {
        if (plan.wage) add(wages, plan.wage)
        else loanWagesMissing++
      }
      continue
    }
    const player = bySlug.get(slug)
    if (player?.market) { add(market, player.market); marketKnown++ }
    const needsShare = plan?.kind === "LOAN_IN" || player?.loanSalaryUnknown && (!plan || plan.kind === "KEEP")
    const wage = needsShare ? plan?.wage ?? null : plan?.wage ?? player?.weeklyWage ?? null
    if (wage) { add(wages, wage); wagesKnown++ }
  }
  const balance = squad.budget ? { currency: squad.budget.currency, amount: squad.budget.amount + (cashflow[squad.budget.currency] ?? 0) } : null
  const wageRoom = squad.wageBudget ? { currency: squad.wageBudget.currency, amount: squad.wageBudget.amount - (wages[squad.wageBudget.currency] ?? 0) } : null
  return { remaining: remaining.length, available: projected.length, starters: starters.length,
    overall: average(projected.map(player => player.baseOverall), 1, 99),
    startingOverall: average(starters.map(player => player.baseOverall), 1, 99),
    potential: average(projected.map(player => player.potential), 1, 99), age: average(projected.map(player => player.age), 0, 120),
    market, wages, spending, income, cashflow, marketKnown, wagesKnown, feesMissing, loanWagesMissing, balance, wageRoom,
    otherCashCurrencies: squad.budget ? Object.keys(cashflow).filter(currency => currency !== squad.budget!.currency) : [],
    otherWageCurrencies: squad.wageBudget ? Object.keys(wages).filter(currency => currency !== squad.wageBudget!.currency) : [],
  }
}
