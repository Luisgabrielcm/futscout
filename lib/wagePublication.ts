// Public presentation contract. No file-system, experimental or provider payload imports.
import { isWageClassification, legacyWageClassification, type WageClassification } from "./wageClassification"
import { formatEconomicInteger } from './economicFormatting'
export type PublishedWage = Readonly<{
  playerId: string
  weeklyEur: number
  kind: "ESTIMATE" | "HISTORICAL_REFERENCE" | "MANUAL" | "RESEARCHED"
  source: "FutScout" | "FootyStats" | "Official" | "External"
  sourceName?: string
  sourceUrl?: string
  classification?: WageClassification
  period: string | null
  confidence: "LOW"
  contractVerified: false
  simulationOnly?: true
}>

/** Same validation for numeric filtering and presentation, without formatting. */
export function validatedWageClassification(wage: PublishedWage | undefined, playerId: string): WageClassification | null {
  if (!wage || wage.playerId !== playerId || !Number.isFinite(wage.weeklyEur) || wage.weeklyEur <= 0 ||
      wage.weeklyEur > Number.MAX_SAFE_INTEGER || wage.confidence !== "LOW" || wage.contractVerified !== false ||
      !["ESTIMATE", "HISTORICAL_REFERENCE", "MANUAL", "RESEARCHED"].includes(wage.kind)) return null
  if (wage.simulationOnly !== undefined && (wage.simulationOnly !== true || wage.kind !== "ESTIMATE" || wage.source !== "FutScout")) return null
  const classification = wage.classification ?? legacyWageClassification(wage.kind === "HISTORICAL_REFERENCE" ? "RECENT_HISTORICAL_REFERENCE" : "WAGE_V2")
  if (!isWageClassification(classification)) return null
  const official = classification.method === "OFFICIAL_REFERENCE"
  const external = wage.source === "External" && classification.method === "HISTORICAL_REFERENCE"
  const manual = wage.kind === "MANUAL" && classification.method === "MANUAL_ENTRY" && wage.source === "FutScout"
  const researched = wage.kind === "RESEARCHED" && classification.method === "RESEARCHED_REFERENCE" &&
    wage.source === "External"
  const reference = ["OFFICIAL_REFERENCE", "HISTORICAL_REFERENCE"].includes(classification.method)
  if ((!manual && !researched && reference !== (wage.kind === "HISTORICAL_REFERENCE")) ||
      (wage.kind === "MANUAL" && !manual) ||
      wage.source !== (researched ? "External" : official ? "Official" : external ? "External" : reference ? "FootyStats" : "FutScout") ||
      ((official || external) && (typeof wage.sourceName !== "string" || !wage.sourceName.trim() || wage.sourceName.length > 160 || !wage.period))) return null
  if ((external || researched) && !wage.sourceUrl) return null
  if (wage.sourceUrl) {
    try {
      const url = new URL(wage.sourceUrl)
      if (url.protocol !== "https:" || url.username || url.password) return null
    } catch { return null }
  }
  return classification
}

export function wagePresentation(wage: PublishedWage | undefined, playerId: string, locale: "pt" | "en", titlePeriod?: "week") {
  const classification = validatedWageClassification(wage, playerId)
  if (!classification || !wage) return null
  const official = classification.method === "OFFICIAL_REFERENCE"
  const external = wage.source === "External" && classification.method === "HISTORICAL_REFERENCE"
  const manual = wage.kind === "MANUAL" && classification.method === "MANUAL_ENTRY" && wage.source === "FutScout"
  const researched = wage.kind === "RESEARCHED" && classification.method === "RESEARCHED_REFERENCE" && wage.source === "External"
  const reference = ["OFFICIAL_REFERENCE", "HISTORICAL_REFERENCE"].includes(classification.method)
  const pt = locale === "pt"
  const value = formatEconomicInteger(wage.weeklyEur, locale)
  const composition = { BASE: pt ? "Base" : "Base", GUARANTEED: pt ? "Garantido" : "Guaranteed", TOTAL: pt ? "Total" : "Total",
    MIXED_UNCLASSIFIED: pt ? "Composição não confirmada" : "Composition unconfirmed", UNKNOWN: pt ? "Composição não confirmada" : "Composition unconfirmed" }[classification.composition]
  const weeklyTitle = titlePeriod === "week"
  const salaryTitlePt = weeklyTitle ? "Salário semanal" : "Salário"
  const referenceTitle = pt ? weeklyTitle ? "Referência salarial semanal" : "Referência salarial"
    : weeklyTitle ? "Weekly salary reference" : "Salary reference"
  return {
    title: wage.simulationOnly ? (pt ? (weeklyTitle ? "Estimativa salarial semanal para simulação" : "Estimativa salarial para simulação")
      : (weeklyTitle ? "Weekly salary estimate for simulation" : "Salary estimate for simulation"))
      : classification.taxType === "NET" ? (pt ? `${salaryTitlePt} líquido` : weeklyTitle ? "Net weekly salary" : "Net salary")
      : classification.taxType === "GROSS" ? (pt ? `${salaryTitlePt} bruto` : weeklyTitle ? "Gross weekly salary" : "Gross salary")
      : researched ? `${referenceTitle} — ${pt ? "base tributária não confirmada" : "tax basis unconfirmed"}`
      : manual ? (pt ? `${salaryTitlePt} cadastrado — composição não confirmada`
        : weeklyTitle ? "Entered weekly salary — composition unconfirmed" : "Entered salary — composition unconfirmed")
      : reference ? `${referenceTitle} — ${pt ? "composição não confirmada" : "composition unconfirmed"}`
      : (pt ? `${salaryTitlePt} estimado — composição não confirmada`
        : weeklyTitle ? "Estimated weekly salary — composition unconfirmed" : "Estimated salary — composition unconfirmed"),
    value: `€ ${value}/${pt ? "semana" : "week"}`,
    label: wage.simulationOnly ? (pt ? "Simulação GAME — baixa confiança" : "GAME simulation — low confidence")
      : manual ? (pt ? "Valor cadastrado — contrato não verificado" : "Entered value — contract unverified")
      : researched ? (pt ? "Valor pesquisado — baixa confiança" : "Researched value — low confidence")
      : official ? (pt ? "Referência oficial histórica — baixa confiança" : "Official historical reference — low confidence")
      : external ? (pt ? "Estimativa da fonte — baixa confiança" : "Source estimate — low confidence")
      : wage.kind === "HISTORICAL_REFERENCE"
      ? (pt ? "Referência histórica — baixa confiança" : "Historical reference — low confidence")
      : (pt ? "Estimado — baixa confiança" : "Estimated — low confidence"),
    sourceUrl: wage.sourceUrl,
    detail: wage.simulationOnly ? (pt ? "FutScout Wage · Estimativa para simulação · Não representa remuneração real ou contrato confirmado" : "FutScout Wage · Simulation estimate · Does not represent real remuneration or a verified contract")
      : `${official || external || researched ? wage.sourceName : wage.source}${wage.period ? ` · ${wage.period}` : ""} · ${composition} · ${pt ? "Vigência contratual não comprovada" : "Current contract not verified"}`,
    comparisonNotice: pt ? "Líquido, bruto e composições diferentes não são diretamente comparáveis." : "Net, gross and different compositions are not directly comparable.",
  }
}
