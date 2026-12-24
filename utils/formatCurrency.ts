import { localeTags, type Locale } from "../lib/i18n/config"

const numberFormats = {
  pt: { full: new Intl.NumberFormat(localeTags.pt, { maximumFractionDigits: 2 }), compact: new Intl.NumberFormat(localeTags.pt, { maximumFractionDigits: 1 }) },
  en: { full: new Intl.NumberFormat(localeTags.en, { maximumFractionDigits: 2 }), compact: new Intl.NumberFormat(localeTags.en, { maximumFractionDigits: 1 }) },
}

export function formatCurrency(value: number, locale: Locale = "pt", currency = "EUR") {
  return (currency === "EUR" ? "€" : currency) + " " + numberFormats[locale].full.format(value)
}

// Published cells can already contain a localized amount and a weekly unit.
const publishedMoney = /^(EUR|[A-Z]{3}|[A-Z]{0,2}\$|[€£¥])\s*(\d[\d.,]*)(.*)$/

const compactUnits = [
  { suffix: "B", divisor: 1_000_000_000, minimum: 999_950_000 },
  { suffix: "M", divisor: 1_000_000, minimum: 999_950 },
  { suffix: "K", divisor: 1_000, minimum: 999.995 },
] as const

export function formatCompactCurrency(value: number | string, locale: Locale = "pt", currency = "EUR"): string {
  if (typeof value === "string") {
    const match = publishedMoney.exec(value)
    if (!match) return value

    const [, unit, amount, suffix] = match
    const numeric = Number(locale === "pt" ? amount.replaceAll(".", "").replace(",", ".") : amount.replaceAll(",", ""))
    const existingUnit = compactUnits.find(({ suffix: mark }) => suffix.startsWith(mark) &&
      (suffix.length === 1 || /^[\s/]/.test(suffix.slice(1))))
    if (!Number.isFinite(numeric)) return value
    return formatCompactCurrency(numeric * (existingUnit?.divisor ?? 1), locale, unit) +
      (existingUnit ? suffix.slice(1) : suffix)
  }

  const magnitude = Math.abs(value)
  // Promote at the same rounding boundary as the preceding display precision.
  const compactUnit = compactUnits.find(({ minimum }) => magnitude >= minimum)
  if (!compactUnit || !Number.isFinite(value)) return formatCurrency(value, locale, currency)

  return (currency === "EUR" ? "€" : currency) + " " +
    numberFormats[locale].compact.format(value / compactUnit.divisor) + compactUnit.suffix
}

export function formatPublishedMoney(value: string, locale: Locale) {
  const match = publishedMoney.exec(value)
  if (!match) return value

  const [, currency, amount, suffix] = match
  const decimalSeparator = locale === "pt" ? "," : "."
  const [integer, fraction] = amount.split(decimalSeparator)
  const decimals = fraction?.replace(/0+$/, "")
  return (currency === "EUR" ? "€" : currency) + " " + integer + (decimals ? decimalSeparator + decimals : "") + suffix
}
