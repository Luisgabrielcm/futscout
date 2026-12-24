import type { Locale } from '../../lib/i18n'
import { estimateNoticeRequired } from '../../lib/economicData/estimateNotice'
import { liveFootballReferenceNotice } from '../../lib/economicData/liveFootballNotice'

export default function EstimatedValueNote({ provider, value, required = false, compact = false, profileSource = false, source, locale = 'pt' }: {
  compact?: boolean; profileSource?: boolean; source?: unknown; required?: boolean; provider?: string; value: number | null | undefined; locale?: Locale;
}) {
  if (compact) return value != null && provider ? <small className="estimatedValueNote">
    {locale === "pt" ? " (estimativa ou referência)" : " (estimate or reference)"}
  </small> : null
  const noteClass = profileSource ? "estimatedValueNote mutedText careerEconomicSource" : "estimatedValueNote"
  const sourceStyle = profileSource ? { display: "block", fontSize: "0.75rem", fontWeight: 400 } : { display: "block" }
  const valuationDate = source && typeof source === 'object' && 'valuationDate' in source && typeof source.valuationDate === 'string' ? source.valuationDate : null
  if (value != null && (provider === 'APISH_TRANSFERMARKT_DATED' || provider === 'HF_TRANSFERMARKT_DATED')) {
    const sourceUrl = source && typeof source === 'object' && 'sourceUrl' in source && typeof source.sourceUrl === 'string' ? source.sourceUrl : null
    return <small className={noteClass} style={sourceStyle}>
      {locale === 'en' ? 'External market reference' : 'Referência externa de mercado'} · {sourceUrl ? <a href={sourceUrl}>Transfermarkt</a> : 'Transfermarkt'} · {valuationDate} · {provider === 'APISH_TRANSFERMARKT_DATED' ? 'via API.SH' : <><a href="https://huggingface.co/datasets/minmaxxxer/transfermarkt-player-market-values-2026-11">minmaxxxer / Hugging Face</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · {locale === 'en' ? 'Selected records matched to EA IDs, shown in euros.' : 'Registros selecionados, associados aos IDs EA e apresentados em euros.'}</>}
    </small>
  }
  if (value != null && (provider === 'INDIEAPIS_FOTMOB_DATED' || provider === 'INDIEAPIS_TRANSFERMARKT_DATED')) {
    const upstream = provider === 'INDIEAPIS_FOTMOB_DATED' ? 'FotMob' : 'Transfermarkt'
    return <small className={noteClass} style={sourceStyle}>
      {locale === 'en' ? 'External market reference' : 'Referência externa de mercado'} · {upstream} · <a href="https://indieapis.com/apis/global-football-data">IndieAPIs / @pitchdata</a> · {valuationDate}
    </small>
  }
  const historicalSources: Record<string, [string,string]> = {
    CUMETTI_TRANSFERMARKT_HISTORICAL: ['Tiago Cumetti · Football Transfers Dataset (2005–2024)', 'https://doi.org/10.5281/zenodo.17921143'],
    HF_TRANSFERMARKT_HISTORICAL: ['minmaxxxer · Transfermarkt Player Market Values', 'https://huggingface.co/datasets/minmaxxxer/transfermarkt-player-market-values-2026-11'],
    DCARIBOU_TRANSFER_HISTORY_MARKET_REFERENCE: ['dcaribou · Transfermarkt Datasets', 'https://github.com/dcaribou/transfermarkt-datasets'],
  }
  const dataset = provider && historicalSources[provider]
  if (dataset && value != null) return <small className={noteClass} style={sourceStyle}>
    {locale === 'en' ? 'External historical reference' : 'Referência histórica externa'} · Transfermarkt via <a href={dataset[1]}>{dataset[0]}</a> · {provider === 'DCARIBOU_TRANSFER_HISTORY_MARKET_REFERENCE' ? <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a> : <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>} · {valuationDate ?? (locale === 'en' ? 'individual valuation date unknown' : 'data individual desconhecida')}. {locale === 'en' ? 'Selected records matched to EA IDs and formatted in euros.' : 'Registros selecionados, associados aos IDs EA e apresentados em euros.'}
  </small>
  const reference = liveFootballReferenceNotice(provider, value, locale)
  if (reference) return <small className={noteClass} style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>{profileSource && (locale === "pt" ? "Estimativa da fonte · " : "Provider estimate · ")}{reference}</small>
  if (provider === 'DCARIBOU_TRANSFERMARKT' && value != null) return <small className={noteClass} style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>
    {locale === 'en' ? 'External historical reference · Transfermarkt via dcaribou dataset (CC0). Snapshot through 6 July 2026; individual valuation date unknown. Not a native FC27 value.' : 'Referência externa histórica · Transfermarkt via dataset dcaribou (CC0). Snapshot até 06/07/2026; data individual de avaliação desconhecida. Não é valor nativo FC27.'}
  </small>
  if (provider === 'TRANSFERMARKT_REFERENCE' && value != null) return <small className={noteClass} style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>
    {locale === 'en' ? 'External reference · Transfermarkt attribution supplied by owner; not independently verified at origin. Not a native FC27 value.' : 'Referência externa · atribuição ao Transfermarkt informada pelo proprietário; não verificada independentemente na origem. Não é valor nativo FC27.'}
  </small>
  if (!(estimateNoticeRequired || required) || provider !== 'FUTSCOUT_VALUE' || value == null) return null
  return <small className={noteClass} style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400 }}>
    {profileSource && 'FutScout · '}{locale === 'en' ? 'Estimated statistical data' : 'Dados estatísticos estimados'}
  </small>
}
