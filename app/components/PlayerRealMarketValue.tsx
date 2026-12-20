import { marketSourceNote } from "./IndieMarketSource"
import EconomicSummary, { EconomicDetails } from "./EconomicSummary"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import { freeAgentContractLabel } from "../../lib/publicEconomicOverlay"
import type { ReactNode } from "react"
import { playerExperienceText } from "../../lib/i18n/playerExperience"
import type { Locale } from "../../lib/i18n/config"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"

type MarketData = PlayerRealLifeProfile["realMarketValue"]
export type RenderEconomicHeader = (summary: ReactNode, details: ReactNode) => ReactNode

function realMarketDisplay(value: MarketData, locale: Locale) {
  const currency = value?.marketCurrency
  const amount = value?.marketValueReadState === "READY" && typeof currency === "string" &&
    Intl.supportedValuesOf("currency").includes(currency) ? value.marketValue : null
  return {
    formatted: amount === null || !currency ? "—" : formatCompactCurrency(amount, locale, currency),
    source: marketSourceNote({ source: value?.economicMarketValue, value: amount, locale }),
    missing: amount === null,
  }
}

export function RealEconomicSummary({ locale, value, marketReference, marketDetails, salary, contract, clause, freeAgent = false, notes, renderHeader }: {
  locale: Locale; value: MarketData; marketReference?: ReactNode; marketDetails?: ReactNode; salary?: ReactNode
  contract?: ReactNode; clause?: ReactNode; clauseConditional?: boolean; freeAgent?: boolean; notes?: ReactNode; renderHeader?: RenderEconomicHeader
}) {
  const market = realMarketDisplay(value, locale)
  const zero = formatCompactCurrency(0, locale)
  const summary = <EconomicSummary locale={locale} context="REAL" freeAgent={freeAgent} fields={{
    marketValue: freeAgent ? zero : marketReference ?? market.formatted,
    weeklySalary: freeAgent ? zero : salary,
    contractUntil: freeAgent ? freeAgentContractLabel(locale) : contract,
    releaseClause: freeAgent ? zero : clause,
  }} />
  const details = !freeAgent && <EconomicDetails locale={locale}>
    {marketReference != null ? marketDetails : market.source}
    {notes}
  </EconomicDetails>
  return renderHeader ? renderHeader(summary, details) : <>{summary}{details}</>
}

export default function PlayerRealMarketValue({ locale, value, compact = false }: {
  locale: Locale
  value: PlayerRealLifeProfile["realMarketValue"]
  compact?: boolean
}) {
  const { formatted, source, missing } = realMarketDisplay(value, locale)
  if (compact) return <>{formatted}</>
  return <section className="profileSection" data-domain="real" aria-labelledby="real-market-title">
    <span className="sectionEyebrow">{playerExperienceText(locale, "realContext")}</span>
    <h2 id="real-market-title">{playerExperienceText(locale, "marketValue")}</h2>
    <strong className="playerMarketValue">{formatted}</strong>
    <EconomicDetails locale={locale}>{source}</EconomicDetails>
    {missing && <p>{playerExperienceText(locale, "marketValueMissing")}</p>}
  </section>
}
