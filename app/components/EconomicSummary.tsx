import { Children, type ReactNode } from "react"
import { visualText } from "../../lib/i18n/visualRevision"
import type { Locale } from "../../lib/i18n/config"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import EstimatedValueNote from "./EstimatedValueNote"

type Fields = Record<"marketValue" | "weeklySalary" | "contractUntil" | "releaseClause", ReactNode>

export default function EconomicSummary({ locale, fields, context, freeAgent, zeroSalary }: {
  locale: Locale
  fields: Fields
  context: "GAME" | "REAL"
  freeAgent?: boolean
  zeroSalary?: boolean
}) {
  return <dl className={`careerFields economicSummary${context === "REAL" ? " realHeaderEconomics" : ""}`}
    aria-label={visualText(locale, "economicData")}
    data-game-economics={context === "GAME" && freeAgent ? "free-agent-zeroed" : undefined}
    data-real-economics={context === "REAL" && freeAgent ? "free-agent-zeroed" : undefined}>
    {(["marketValue", "weeklySalary", "contractUntil", "releaseClause"] as const).map(field =>
      <div key={field} className="economicField" data-economic-field={field}>
        <dt className="economicLabel">{visualText(locale, field)}</dt>
        <dd className="economicValue" data-game-salary={field === "weeklySalary" && zeroSalary ? "zeroed" : undefined}>
          {fields[field] ?? "—"}
        </dd>
      </div>)}
  </dl>
}

export function EconomicDetails({ locale, children }: { locale: Locale; children: ReactNode }) {
  const notes = Children.toArray(children)
  if (!notes.length) return null
  return <details className="economicDetails">
    <summary>{locale === "pt" ? "Detalhes econômicos" : "Economic details"}</summary>
    <div>{notes}</div>
  </details>
}

export function MarketEconomicField({ locale, value }: { locale: Locale; value: number | string | null | undefined }) {
  return <div className="economicField">
    <dt className="economicLabel">{visualText(locale, "marketValue")}</dt>
    <dd className="economicValue cardMoney">{formatCompactCurrency(value ?? "—", locale)}</dd>
  </div>
}

export function MarketEconomicNotes({ locale, players }: { locale: Locale; players: readonly {
  id: string; name: string; value?: number | null; source?: { provider: string; noticeRequired?: boolean } | null; reference?: string
}[] }) {
  return <EconomicDetails locale={locale}>{players.flatMap(({ id, name, value, source, reference }) => {
    const note = EstimatedValueNote({ source, value, required: source?.noticeRequired, provider: source?.provider, locale })
    return note || reference ? [<section key={id}><strong>{name}</strong>{note}
      {reference && <small className="careerEconomicSource">{reference}</small>}</section>] : []
  })}</EconomicDetails>
}
