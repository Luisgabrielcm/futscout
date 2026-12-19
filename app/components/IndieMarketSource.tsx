import type { Locale } from '../../lib/i18n'
import type { Player } from '../../types/player'
import EstimatedValueNote from './EstimatedValueNote'

export default function IndieMarketSource({ source, value, locale }: {
  source?: Player['economicMarketValue']
  value: number | null
  locale: Locale
}) {
  if (!source || value == null) return null
  const showSource = source.noticeRequired || ["FUTSCOUT_VALUE", "LIVE_FOOTBALL",
    "INDIEAPIS_FOTMOB_DATED", "INDIEAPIS_TRANSFERMARKT_DATED"].includes(source.provider)
  if (!showSource) return null
  return <EstimatedValueNote profileSource source={source} provider={source.provider}
    required={source.noticeRequired || source.provider === "FUTSCOUT_VALUE"} value={value} locale={locale} />
}
