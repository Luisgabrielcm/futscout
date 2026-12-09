import type { Locale } from '../../lib/i18n'
import { estimateNoticeRequired } from '../../lib/economicData/estimateNotice'
import { liveFootballReferenceNotice } from '../../lib/economicData/liveFootballNotice'

export default function EstimatedValueNote({ provider, value, required = false, source, locale = 'pt' }: {
  source?: unknown; required?: boolean; provider?: string; value: number | null | undefined; locale?: Locale;
}) {
  const valuationDate = source && typeof source === 'object' && 'valuationDate' in source && typeof source.valuationDate === 'string' ? source.valuationDate : null
  const historicalSources: Record<string, [string,string]> = {
    CUMETTI_TRANSFERMARKT_HISTORICAL: ['Tiago Cumetti · Football Transfers Dataset (2005–2024)', 'https://doi.org/10.5281/zenodo.17921143'],
    HF_TRANSFERMARKT_HISTORICAL: ['minmaxxxer · Transfermarkt Player Market Values', 'https://huggingface.co/datasets/minmaxxxer/transfermarkt-player-market-values-2026-11'],
    DCARIBOU_TRANSFER_HISTORY_MARKET_REFERENCE: ['dcaribou · Transfermarkt Datasets', 'https://github.com/dcaribou/transfermarkt-datasets'],
  }
  const dataset = provider && historicalSources[provider]
  if (dataset && value != null) return <small className="estimatedValueNote" style={{display:'block'}}>
    {locale === 'en' ? 'External historical reference' : 'Referência histórica externa'} · Transfermarkt via <a href={dataset[1]}>{dataset[0]}</a> · {provider === 'DCARIBOU_TRANSFER_HISTORY_MARKET_REFERENCE' ? <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a> : <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>} · {valuationDate ?? (locale === 'en' ? 'individual valuation date unknown' : 'data individual desconhecida')}. {locale === 'en' ? 'Selected records matched to EA IDs and formatted in EUR.' : 'Registros selecionados, associados aos IDs EA e apresentados em EUR.'}
  </small>
  const reference = liveFootballReferenceNotice(provider, value, locale)
  if (reference) return <small className="estimatedValueNote" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>{reference}</small>
  if (provider === 'DCARIBOU_TRANSFERMARKT' && value != null) return <small className="estimatedValueNote" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>
    {locale === 'en' ? 'External historical reference · Transfermarkt via dcaribou dataset (CC0). Snapshot through 6 July 2026; individual valuation date unknown. Not a native FC27 value.' : 'Referência externa histórica · Transfermarkt via dataset dcaribou (CC0). Snapshot até 06/07/2026; data individual de avaliação desconhecida. Não é valor nativo FC27.'}
  </small>
  if (provider === 'TRANSFERMARKT_REFERENCE' && value != null) return <small className="estimatedValueNote" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>
    {locale === 'en' ? 'External reference · Transfermarkt attribution supplied by owner; not independently verified at origin. Not a native FC27 value.' : 'Referência externa · atribuição ao Transfermarkt informada pelo proprietário; não verificada independentemente na origem. Não é valor nativo FC27.'}
  </small>
  if (!(estimateNoticeRequired || required) || provider !== 'FUTSCOUT_VALUE' || value == null) return null
  return <small className="estimatedValueNote" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>
    {locale === 'en' ? 'Estimated statistical data' : 'Dados estatísticos estimados'}
  </small>
}
