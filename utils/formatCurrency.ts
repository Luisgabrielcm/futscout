import { localeTags, type Locale } from "../lib/i18n/config"

export function formatCurrency(value: number, locale: Locale = "pt", currency = "EUR") {
  const number = new Intl.NumberFormat(localeTags[locale], { maximumFractionDigits: 2 })
  return (currency === "EUR" ? "€" : currency) + " " + number.format(value)
}

// Published cells can already contain a localized amount and a weekly unit.
export function formatPublishedMoney(value: string, locale: Locale) {
  const match = /^(EUR|[A-Z]{3}|[A-Z]{0,2}\$|[€£¥])\s*(\d[\d.,]*)(.*)$/.exec(value)
  if (!match) return value

  const [, currency, amount, suffix] = match
  const decimalSeparator = locale === "pt" ? "," : "."
  const [integer, fraction] = amount.split(decimalSeparator)
  const decimals = fraction?.replace(/0+$/, "")
  return (currency === "EUR" ? "€" : currency) + " " + integer + (decimals ? decimalSeparator + decimals : "") + suffix
}
