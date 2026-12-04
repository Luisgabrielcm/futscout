import type { EconomicCell } from '../../lib/fc27Economics'

export default function CareerEconomicValue({ cell }: { cell: EconomicCell | null }) {
  return <span className="careerEconomicValue"><span className="careerEconomicAmount">{cell?.value ?? '—'}</span>{cell && <small className="mutedText careerEconomicSource">{cell.source}</small>}</span>
}
