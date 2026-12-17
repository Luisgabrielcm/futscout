import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import type { EconomicCell } from '../../lib/fc27Economics'

export default function CareerEconomicValue({ cell, compact = false, weekly = false }: { cell: EconomicCell | null; compact?: boolean; weekly?: boolean }) {
  const value = weekly ? withoutWeeklyUnit(cell?.value) : cell?.value
  return <span className="careerEconomicValue"><span className="careerEconomicAmount">{value ?? '—'}</span>{cell && !compact && <small className="mutedText careerEconomicSource">{cell.sourceUrl ? <a href={cell.sourceUrl}>{cell.source}</a> : cell.source}</small>}</span>
}
