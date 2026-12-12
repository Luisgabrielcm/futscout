import type { Locale } from '../i18n'

/** Consultation time is not an individual valuation date. */
export function liveFootballReferenceNotice(provider: string | undefined, value: number | null | undefined, locale: Locale) {
  if (provider !== 'LIVE_FOOTBALL' || value == null || !Number.isFinite(value) || value <= 0) return null
  return locale === 'en'
    ? 'External reference · LIVE_FOOTBALL · valuation date unconfirmed. Not a native FC27 value.'
    : 'Referência externa · LIVE_FOOTBALL · data de avaliação não confirmada. Não é valor nativo FC27.'
}
