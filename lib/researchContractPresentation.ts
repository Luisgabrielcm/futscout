import type { ResearchContract } from "./researchEconomic"
import { formatEconomicDay } from './economicFormatting'

export function formatResearchContract(contract: ResearchContract, locale: "pt" | "en") {
  if (contract.precision === "YEAR") return contract.until
  if (contract.precision === "MONTH") {
    const [year, month] = contract.until.split("-")
    return locale === "pt" ? `${month}/${year}` : `${year}-${month}`
  }
  return formatEconomicDay(new Date(`${contract.until}T00:00:00Z`), locale)
}

