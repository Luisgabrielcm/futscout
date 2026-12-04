import { ECONOMIC_FILTER_KEYS } from '../../lib/fc27CatalogEconomics'

export type EconomicDraft = Partial<Record<typeof ECONOMIC_FILTER_KEYS[number], string>> & { economicContext?: 'GAME' | 'REAL' }
export const economicFilterLabels = {
  minWeeklyWage: ['Salário semanal mínimo (EUR)', 'Minimum weekly salary (EUR)'], maxWeeklyWage: ['Salário semanal máximo (EUR)', 'Maximum weekly salary (EUR)'],
  minContractYear: ['Vencimento a partir do ano', 'Contract expiry from year'], maxContractYear: ['Vencimento até o ano', 'Contract expiry to year'],
  minReleaseClause: ['Cláusula mínima (EUR)', 'Minimum release clause (EUR)'], maxReleaseClause: ['Cláusula máxima (EUR)', 'Maximum release clause (EUR)'],
} as const
export default function CareerEconomicFilters({ value, onChange, locale }: { value: EconomicDraft; onChange: (v: EconomicDraft) => void; locale: 'pt' | 'en' }) {
  const en = locale === 'en'
  return <fieldset style={{ minWidth: 0, margin: '1rem 0', border: '1px solid #333', borderRadius: 12, padding: 12 }}>
    <legend>{en ? 'Salary, contract and clause' : 'Salário, contrato e cláusula'}</legend>
    <p className="mutedText">{en ? 'EUR/week. Unknown values do not match a numeric filter. Eligible FC27 salaries are the principal reference; confirmed Real contracts and clauses remain authoritative.' : 'EUR/semana. Valores desconhecidos não atendem a filtros numéricos. Salários FC27 elegíveis são a referência principal; contratos e cláusulas reais confirmados são preservados.'}</p>
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,12rem),1fr))' }}>
      <label className="filterField">{en ? 'Economic context' : 'Contexto econômico'}<select value={value.economicContext ?? 'GAME'} onChange={e => onChange({ ...value, economicContext: e.target.value as 'GAME' | 'REAL' })}>
        <option value="GAME">Game</option><option value="REAL">Real</option></select></label>
      {ECONOMIC_FILTER_KEYS.map(key => <label key={key} className="filterField">{economicFilterLabels[key][en ? 1 : 0]}
        <input type="number" inputMode="numeric" min={key.includes('Year') ? 1900 : 0} max={key.includes('Year') ? 2200 : Number.MAX_SAFE_INTEGER} step="1"
          value={value[key] ?? ''} onChange={e => onChange({ ...value, [key]: e.target.value })} style={{ width: '100%', minWidth: 0 }} />
      </label>)}
    </div>
  </fieldset>
}
