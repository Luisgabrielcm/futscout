// Intl constructors are expensive inside a catalogue-wide projection. Reuse
// presentation-only formatters; no player data or formatted values are cached.
type Locale = 'pt' | 'en'
const language = (locale: Locale) => locale === 'pt' ? 'pt-BR' : 'en-GB'
const integers = {
  pt: new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }),
  en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }),
}
const days = {
  pt: new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }),
  en: new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' }),
}
const currencies = new Map<string, Intl.NumberFormat>()

export function formatEconomicInteger(value: number, locale: Locale) {
  return integers[locale === 'pt' ? 'pt' : 'en'].format(value)
}

export function formatEconomicDay(value: Date, locale: Locale) {
  return days[locale === 'pt' ? 'pt' : 'en'].format(value)
}

export function formatEconomicCurrency(value: number, currency: string, locale: Locale, whole = false) {
  const key = `${language(locale)}:${currency}:${whole ? 'whole' : 'default'}`
  let formatter = currencies.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(language(locale), { style: 'currency', currency,
      ...(whole ? { maximumFractionDigits: 0 } : {}) })
    // Public clauses currently admit EUR/GBP/USD. Bound the cache even if a
    // future caller introduces arbitrary valid ISO currency identifiers.
    if (currencies.size < 16) currencies.set(key, formatter)
  }
  return formatter.format(value)
}
