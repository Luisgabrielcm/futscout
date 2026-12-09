import type { Locale } from '../../lib/i18n'
import { estimateNoticeRequired } from '../../lib/economicData/estimateNotice'
import { liveFootballReferenceNotice } from '../../lib/economicData/liveFootballNotice'

export default function EstimatedValueNote({ provider, value, required = false, locale = 'pt' }: {
  required?: boolean; provider?: string; value: number | null | undefined; locale?: Locale;
}) {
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
