import { Children, useId, type ReactNode } from "react"
import type { Locale } from "../../lib/i18n/config"

export default function MarketValueInformation({ locale, children }: { locale: Locale; children: ReactNode }) {
  const id = useId()
  const details = Children.toArray(children)
  if (details.length === 0) return null

  const label = locale === "pt" ? "Informações sobre o valor de mercado" : "Market value information"
  return <span className="marketValueInformation">
    <button type="button" className="marketValueSourceButton" aria-label={label} popoverTarget={id}>
      {locale === "pt" ? "Fonte" : "Source"}
    </button>
    <span id={id} className="marketValueInfoPopover" popover="auto" role="region" aria-label={label}>
      {details}
    </span>
  </span>
}
