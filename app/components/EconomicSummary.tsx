import { type ReactNode } from "react"
import { visualText } from "../../lib/i18n/visualRevision"
import type { Locale } from "../../lib/i18n/config"
import { formatCompactCurrency } from "../../utils/formatCurrency"

type Fields = Record<"marketValue" | "weeklySalary" | "contractUntil" | "releaseClause", ReactNode>

export default function EconomicSummary({ locale, fields, context, freeAgent, zeroSalary, estimatedMarket, estimatedSalary }: {
  locale: Locale
  fields: Fields
  context: "GAME" | "REAL"
  freeAgent?: boolean
  zeroSalary?: boolean
  estimatedMarket?: boolean
  estimatedSalary?: boolean
}) {
  return <dl className={`careerFields economicSummary${context === "REAL" ? " realHeaderEconomics" : ""}`}
    aria-label={visualText(locale, "economicData")}
    data-game-economics={context === "GAME" && freeAgent ? "free-agent-zeroed" : undefined}
    data-real-economics={context === "REAL" && freeAgent ? "free-agent-zeroed" : undefined}>
    {(["marketValue", "weeklySalary", "contractUntil", "releaseClause"] as const).map(field =>
      <div key={field} className="economicField" data-economic-field={field}>
        <dt className="economicLabel">{visualText(locale, field)}
          {!freeAgent && ((field === "marketValue" && estimatedMarket) || (field === "weeklySalary" && estimatedSalary))
            ? (locale === "pt" ? " (estimado)" : " (estimated)") : null}
        </dt>
        <dd className="economicValue" data-game-salary={field === "weeklySalary" && zeroSalary ? "zeroed" : undefined}>
          {fields[field] ?? "—"}
        </dd>
      </div>)}
  </dl>
}

export function MarketEconomicField({ locale, value }: { locale: Locale; value: number | string | null | undefined }) {
  return <div className="economicField">
    <dt className="economicLabel">{visualText(locale, "marketValue")}</dt>
    <dd className="economicValue cardMoney">{formatCompactCurrency(value ?? "—", locale)}</dd>
  </div>
}
