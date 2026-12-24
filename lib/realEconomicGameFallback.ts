import { careerEconomicCells, squadGameContractCell, type CareerEconomicView, type EconomicCell } from './fc27Economics'
import type { SelectedEaRow } from './selectedEaCatalog.server'
import type { Locale } from './i18n/config'

type GameEconomics = Pick<SelectedEaRow, 'available' | 'club' | 'gameFreeAgent' | 'lastVersion' | 'careerMoney' |
  'careerScouting' | 'squadWeeklyWageEur' | 'contractUntilYear' | 'contractRosterVersion' |
  'squadWageRosterVersion' | 'careerManagerMarket' | 'openFootballMarket' | 'preliminaryMarket'>

export const canUseGameEconomics = (row: GameEconomics | null) => Boolean(row?.available && row.club && !row.gameFreeAgent)

export function realGameEconomicReference(cell: EconomicCell | null, locale: Locale): EconomicCell | null {
  if (!cell) return null
  const prefix = locale === 'pt' ? 'Referência Game · dado real não confirmado' : 'Game reference · real-world figure unverified'
  return { value: cell.value, source: prefix + ' · ' + cell.source, sourceUrl: cell.sourceUrl }
}

const careerMoneyCell = (locale: Locale) => (amount: number | undefined, currency: string | undefined, source: string, sourceUrl?: string): EconomicCell | null =>
    amount !== undefined && Number.isFinite(amount) && amount > 0 && currency && /^[A-Z]{3}$/.test(currency)
      ? { value: new Intl.NumberFormat(locale === 'pt' ? 'pt-BR' : 'en-GB', { style: 'currency', currency,
        currencyDisplay: 'code', maximumFractionDigits: 2 }).format(amount), source, sourceUrl } : null

function gameMarketObservation(row: GameEconomics, locale: Locale) {
  const save = locale === "pt" ? "EA SPORTS FC · Modo Carreira" : "EA SPORTS FC · Career Mode"
  const marketValue = row.careerMoney?.MARKET_VALUE
  const { careerScouting: scouting, careerManagerMarket: management, openFootballMarket: external, preliminaryMarket: preliminary } = row
  return [
    { amount: marketValue?.amount, currency: marketValue?.currency ?? "EUR", source: save + " · " + (marketValue?.rosterVersion ?? row.lastVersion) },
    { amount: scouting?.displayedXvt, currency: scouting?.currency, source: save + (locale === "pt" ? " · xVT aproximado" : " · approximate xVT") },
    { amount: management?.amount, currency: management?.currency, source: "FC Career Manager · " + management?.squadDate, url: management?.sourceUrl },
    { amount: external?.amount, currency: external?.currency, source: "OpenFootballBase · " + external?.snapshotDate },
    { amount: preliminary?.amount, currency: preliminary?.currency, source: locale === "pt" ? "Estimativa preliminar FutScout · baixa confiança" : "FutScout preliminary estimate · low confidence" },
  ].find(({ amount, currency }) => typeof amount === "number" && Number.isFinite(amount) && amount > 0 && currency && /^[A-Z]{3}$/.test(currency))
}

function gameMarketCell(row: GameEconomics, locale: Locale) {
  const observation = gameMarketObservation(row, locale)
  return observation ? careerMoneyCell(locale)(observation.amount, observation.currency, observation.source, observation.url) : null
}

export function gameMarketReferenceEur(row: GameEconomics): number | undefined {
  if (!canUseGameEconomics(row)) return undefined
  const observation = gameMarketObservation(row, "en")
  return observation?.currency === "EUR" ? observation.amount : undefined
}

export function publishedGameMarketReference(row: GameEconomics | null, readState: string, locale: Locale) {
  return row && readState === "MISSING_CURRENT" && canUseGameEconomics(row) ? gameMarketCell(row, locale) ?? undefined : undefined
}

export function realGameEconomicFallback(row: GameEconomics | null, career: CareerEconomicView | undefined, locale: Locale) {
  if (!row || !canUseGameEconomics(row)) return { market: null, salary: null, contract: null, clause: null }
  const pt = locale === 'pt'
  const save = pt ? 'EA SPORTS FC · Modo Carreira' : 'EA SPORTS FC · Career Mode'
  const roster = pt ? 'EA SPORTS FC · Elenco oficial' : 'EA SPORTS FC · Official squad'
  const money = careerMoneyCell(locale)
  const year = (value: number | undefined, source: string): EconomicCell | null =>
    Number.isInteger(value) && value! >= 1900 && value! <= 2200 ? { value: String(value), source } : null
  const version = (label: string, build = row.lastVersion) => label + ' · ' + build
  const observed = row.careerMoney
  const scouting = row.careerScouting
  const base = careerEconomicCells(career, locale, 'GAME')
  const clause = observed?.RELEASE_CLAUSE
  const wage = observed?.WAGE_WEEKLY
  return {
    market: realGameEconomicReference(gameMarketCell(row, locale), locale),
    salary: realGameEconomicReference(
      money(wage?.amount, wage?.currency ?? 'EUR', version(save, wage?.rosterVersion)) ??
      money(scouting?.weeklyWage, scouting?.currency, save) ??
      money(row.squadWeeklyWageEur, 'EUR', version(roster, row.squadWageRosterVersion)) ?? base.salary, locale),
    contract: realGameEconomicReference(
      year(row.contractUntilYear, version(roster, row.contractRosterVersion)) ??
      year(scouting?.contractYear, save) ?? base.contract ?? squadGameContractCell(career, locale), locale),
    clause: realGameEconomicReference(
      clause?.releaseClauseAbsent ? null : money(clause?.amount, clause?.currency ?? 'EUR', version(save, clause?.rosterVersion)) ??
      (career?.clause.reference?.sourceContext === 'REAL' ? null : base.clause), locale),
  }
}
