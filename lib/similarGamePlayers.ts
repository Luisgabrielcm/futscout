export type ComparableGamePlayer = {
  id: string
  position: string
  secondaryPosition?: string | null
  secondaryPositions: string[]
  officialOverall: number
}

const neighbors: Record<string, readonly string[]> = {
  PE: ["ME", "SA", "PD"], ME: ["PE", "MD"], MD: ["PD", "ME"], PD: ["MD", "SA", "PE"],
  ATA: ["SA"], SA: ["ATA", "PE", "PD", "MEI"], MEI: ["SA", "MC"],
  MC: ["MEI", "VOL"], VOL: ["MC", "ZAG"], ZAG: ["VOL"],
  LE: ["ADE", "LD"], ADE: ["LE", "ADD"], LD: ["ADD", "LE"], ADD: ["LD", "ADE"],
}

export function gameComparisonPositions(player: Omit<ComparableGamePlayer, "officialOverall">) {
  const registered = new Set([player.position, ...player.secondaryPositions, ...(player.secondaryPosition ? [player.secondaryPosition] : [])])
  const positions = [...registered].filter(position => player.position === "GOL" ? position === "GOL" : position !== "GOL")
  const related = [...new Set(positions.flatMap(position => neighbors[position] ?? []))].filter(position => !positions.includes(position))
  return { positions, related }
}

export function selectSimilarGamePlayers<T extends ComparableGamePlayer>(player: ComparableGamePlayer, candidates: T[]): T[] {
  const { positions, related } = gameComparisonPositions(player)
  return candidates.flatMap(candidate => {
    if (candidate.id === player.id || (candidate.position === "GOL") !== (player.position === "GOL")) return []
    const gap = Math.abs(candidate.officialOverall - player.officialOverall)
    const exact = candidate.position === player.position
    const recorded = positions.includes(candidate.position) ||
      (related.includes(candidate.position) && [candidate.secondaryPosition, ...candidate.secondaryPositions].includes(player.position))
    const tier = exact && gap <= 4 ? 0 :
      recorded && gap <= 5 ? 1 :
      related.includes(candidate.position) && gap <= 6 ? 2 :
      exact && gap <= 7 ? 3 : -1
    return tier < 0 ? [] : [{ candidate, tier, gap }]
  }).sort((a, b) =>
    a.tier - b.tier || a.gap - b.gap ||
    b.candidate.officialOverall - a.candidate.officialOverall ||
    (a.candidate.id < b.candidate.id ? -1 : a.candidate.id > b.candidate.id ? 1 : 0)
  ).slice(0, 8).map(entry => entry.candidate)
}
