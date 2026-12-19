import { localeTags, type Locale } from "../lib/i18n/config"

export function formatCurrency(value: number, locale: Locale = "pt", currency = "EUR") {
  const number = new Intl.NumberFormat(localeTags[locale], { maximumFractionDigits: 2 })
  return (currency === "EUR" ? "€" : currency) + " " + number.format(value)
}

// Published cells can already contain a localized amount and a weekly unit.
const publishedMoney = /^(EUR|[A-Z]{3}|[A-Z]{0,2}\$|[€£¥])\s*(\d[\d.,]*)(.*)$/

export function formatCompactCurrency(value: number | string, locale: Locale = "pt", currency = "EUR"): string {
  if (typeof value === "string") {
    const match = publishedMoney.exec(value)
    if (!match) return value

    const [, unit, amount, suffix] = match
    const numeric = Number(locale === "pt" ? amount.replaceAll(".", "").replace(",", ".") : amount.replaceAll(",", ""))
    return Number.isFinite(numeric) ? formatCompactCurrency(numeric, locale, unit) + suffix : value
  }

  const magnitude = Math.abs(value)
  if (magnitude < 1_000) return formatCurrency(value, locale, currency)

  // Avoid displaying amounts that round up to a million as 1,000K.
  const millions = magnitude >= 999_950
  const number = new Intl.NumberFormat(localeTags[locale], { maximumFractionDigits: 1 })
  return (currency === "EUR" ? "€" : currency) + " " +
    number.format(value / (millions ? 1_000_000 : 1_000)) + (millions ? "M" : "K")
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
