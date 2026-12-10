import type { Locale } from '../../lib/i18n'
import type { Player } from '../../types/player'
import EstimatedValueNote from './EstimatedValueNote'

export default function IndieMarketSource({ source, value, locale }: {
  source?: Player['economicMarketValue']
  value: number | null
  locale: Locale
}) {
  if (!source || value == null || !['INDIEAPIS_FOTMOB_DATED', 'INDIEAPIS_TRANSFERMARKT_DATED'].includes(source.provider)) return null
  return <details>
    <summary>{locale === 'pt' ? 'Fonte da avaliação' : 'Valuation source'}</summary>
    <EstimatedValueNote source={source} provider={source.provider} value={value} locale={locale} />
  </details>
}
