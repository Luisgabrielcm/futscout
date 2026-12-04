import type { ResearchContract } from "./researchEconomic"

export function formatResearchContract(contract: ResearchContract, locale: "pt" | "en") {
  if (contract.precision === "YEAR") return contract.until
  if (contract.precision === "MONTH") {
    const [year, month] = contract.until.split("-")
    return locale === "pt" ? `${month}/${year}` : `${year}-${month}`
  }
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : "en-GB", { timeZone: "UTC",
    day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(`${contract.until}T00:00:00Z`))
}

