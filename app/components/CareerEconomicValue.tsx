import { formatCompactCurrency, formatPublishedMoney } from "../../utils/formatCurrency"
import type { Locale } from "../../lib/i18n/config"
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import type { EconomicCell } from '../../lib/fc27Economics'

export default function CareerEconomicValue({ cell, locale, compact = false, compactAmount = false, weekly = false }: { cell: EconomicCell | null; locale: Locale; compact?: boolean; compactAmount?: boolean; weekly?: boolean }) {
  const value = weekly ? withoutWeeklyUnit(cell?.value) : cell?.value
  const formatAmount = compactAmount ? formatCompactCurrency : formatPublishedMoney
  return <span className="careerEconomicValue"><span className="careerEconomicAmount">{value == null ? '—' : formatAmount(value, locale)}</span>{cell && !compact && <small className="mutedText careerEconomicSource">{cell.sourceUrl ? <a href={cell.sourceUrl}>{cell.source}</a> : cell.source}</small>}</span>
}
