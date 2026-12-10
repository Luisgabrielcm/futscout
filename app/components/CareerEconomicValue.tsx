import type { EconomicCell } from '../../lib/fc27Economics'

export default function CareerEconomicValue({ cell, compact = false }: { cell: EconomicCell | null; compact?: boolean }) {
  return <span className="careerEconomicValue"><span className="careerEconomicAmount">{cell?.value ?? '—'}</span>{cell && !compact && <small className="mutedText careerEconomicSource">{cell.source}</small>}</span>
}
