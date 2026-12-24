import { formatCompactCurrency } from "../../utils/formatCurrency"
import type { Locale } from "../../lib/i18n/config"
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import type { EconomicCell } from '../../lib/fc27Economics'

export default function CareerEconomicValue({ cell, locale, weekly = false }: { cell: EconomicCell | null; locale: Locale; weekly?: boolean }) {
  const value = weekly ? withoutWeeklyUnit(cell?.value) : cell?.value
  return <span className="careerEconomicValue"><span className="careerEconomicAmount">{value == null ? '—' : formatCompactCurrency(value, locale)}</span></span>
}
