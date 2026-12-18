import IndieMarketSource from "./IndieMarketSource"
import { formatCurrency } from "../../utils/formatCurrency"
import { freeAgentContractLabel } from "../../lib/publicEconomicOverlay"
import type { ReactNode } from "react"
import { playerExperienceText } from "../../lib/i18n/playerExperience"
import { localeTags, type Locale } from "../../lib/i18n/config"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"

export function RealEconomicSummary({ locale, value, marketReference, salary, salaryEstimated = false, contract, clause, freeAgent = false }: {
  locale: Locale; value: PlayerRealLifeProfile["realMarketValue"]; marketReference?: ReactNode; salary?: ReactNode; salaryEstimated?: boolean; contract?: ReactNode; clause?: ReactNode; clauseConditional?: boolean; freeAgent?: boolean
}) {
  const en = locale === "en"
  return <dl className="careerFields realHeaderEconomics" data-real-economics={freeAgent ? "free-agent-zeroed" : undefined} aria-label={en ? "Real-world economic data" : "Dados econômicos da Vida real"}>
    <div><dt id="real-market-title">{en ? "Market value" : "Valor de mercado"}</dt><dd>{freeAgent ? formatCurrency(0, locale) : marketReference ?? <><PlayerRealMarketValue locale={locale} value={value} compact /><IndieMarketSource source={value?.economicMarketValue} value={value?.marketValue ?? null} locale={locale} /></>}</dd></div>
    <div><dt>{en ? "Weekly salary" : "Salário semanal"}</dt><dd>{freeAgent ? formatCurrency(0, locale) : salary ?? "—"}{!freeAgent && salary && salaryEstimated && <small className="realEconomicQualifier">{en ? "Estimated" : "Estimado"}</small>}</dd></div>
    <div><dt>{en ? "Contract until" : "Contrato até"}</dt><dd>{freeAgent ? freeAgentContractLabel(locale) : contract ?? "—"}</dd></div>
    <div><dt>{en ? "Release clause" : "Cláusula de rescisão"}</dt><dd>{freeAgent ? formatCurrency(0, locale) : clause ?? "—"}</dd></div>
  </dl>
}

export default function PlayerRealMarketValue({ locale, value, compact = false }: {
  locale: Locale
  value: PlayerRealLifeProfile["realMarketValue"]
  compact?: boolean
}) {
  const currency = value?.marketCurrency
  const amount = value?.marketValueReadState === "READY" && typeof currency === "string" &&
    Intl.supportedValuesOf("currency").includes(currency) ? value.marketValue : null
  const source = amount !== null ? value?.economicMarketValue : null
  // Live Football valuations are reference estimates, not observed sale prices.
  // Do not infer the nature of other providers from HIGH identity confidence.
  const providerEstimate = source?.provider === "LIVE_FOOTBALL"
  const formatted = amount !== null ? new Intl.NumberFormat(localeTags[locale], {
    style: "currency", currency: currency!, currencyDisplay: "code", maximumFractionDigits: 2,
  }).format(amount) : "—"
  if (compact) return <>{formatted}{amount !== null && (providerEstimate || source?.provider === "FUTSCOUT_VALUE" || source?.noticeRequired) && <small className="realEconomicQualifier">{locale === "pt" ? "Estimado" : "Estimated"}</small>}</>
  return <section className="profileSection" data-domain="real" aria-labelledby="real-market-title">
    <span className="sectionEyebrow">{playerExperienceText(locale, "realContext")}</span>
    <h2 id="real-market-title">{playerExperienceText(locale, providerEstimate ? "marketValueProviderEstimate" : "marketValue")}</h2>
    <strong className="playerMarketValue">{amount !== null ? new Intl.NumberFormat(localeTags[locale], {
      style: "currency", currency: currency!, currencyDisplay: "code", maximumFractionDigits: 2,
    }).format(amount) : "—"}</strong>
    {amount === null && <p>{playerExperienceText(locale, "marketValueMissing")}</p>}
  </section>
}
