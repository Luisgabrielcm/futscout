import { FC_IQ_CODES } from "./fcIq"
import { gameComparisonPositions } from "./similarGamePlayers"

type TacticalProfile = {
  id: string
  position: string
  secondaryPositions: string[]
  overall: number
  attributes: Readonly<Record<string, number>>
  roles?: readonly number[] | null
  traits?: readonly number[]
  height?: number | null
  weight?: number | null
}

const technicalFields: Record<string, string> = {
  ATA: "finishing positioning shotPower reactions composure sprintSpeed",
  SA: "finishing positioning vision ballControl shortPassing dribblingStat",
  MEI: "vision shortPassing ballControl dribblingStat positioning composure",
  MC: "shortPassing longPassing vision ballControl stamina reactions",
  VOL: "interceptions defensiveAwareness standingTackle shortPassing strength stamina",
  ZAG: "interceptions defensiveAwareness standingTackle headingAccuracy strength jumping",
  GOL: "gkDiving gkHandling gkKicking gkPositioning gkReflexes",
}
const flank = "crossing acceleration sprintSpeed stamina dribblingStat agility"
const fullBack = "crossing acceleration sprintSpeed stamina defensiveAwareness standingTackle"

function roleKeys(player: TacticalProfile, position: string) {
  return new Set(player.roles?.flatMap(code => {
    const role = FC_IQ_CODES[code]
    return role?.position === position ? [role.name] : []
  }))
}

function overlapPenalty<T>(a: ReadonlySet<T>, b: ReadonlySet<T>, scale: number) {
  const size = new Set([...a, ...b]).size
  return size ? (1 - [...a].filter(value => b.has(value)).length / size) * scale : 0
}

function flagDistance(a: readonly number[], b: readonly number[]) {
  let total = 0
  let different = 0
  for (let index = 0; index < Math.min(a.length, b.length); index++) {
    for (let bits = (a[index] | b[index]) >>> 0; bits; bits = (bits & (bits - 1)) >>> 0) total++
    for (let bits = (a[index] ^ b[index]) >>> 0; bits; bits = (bits & (bits - 1)) >>> 0) different++
  }
  return total ? different / total : 0
}

export function tacticalDistance(reference: TacticalProfile, candidate: TacticalProfile): number | null {
  if (reference.id === candidate.id || (reference.position === "GOL") !== (candidate.position === "GOL")) return null
  const { positions, related } = gameComparisonPositions(reference)
  const candidatePositions = [candidate.position, ...candidate.secondaryPositions]
  const match = positions.find(position => candidatePositions.includes(position))
  const neighbor = related.find(position => candidatePositions.includes(position))
  if (!match && !neighbor) return null
  const position = match ?? reference.position
  const keeper = position === "GOL"
  const focus = technicalFields[position] ?? (["LD", "LE", "ADE", "ADD"].includes(position) ? fullBack : flank)
  const fields = keeper ? focus.split(" ") : ["pace", "passing", "shooting", "dribbling", "defending", "physical", ...focus.split(" ")]
  let sum = 0
  let weight = 0
  let known = 0
  for (const [index, field] of fields.entries()) {
    const a = reference.attributes[field], b = candidate.attributes[field]
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue
    const priority = keeper || index >= 6 ? 2 : 1
    sum += (a - b) ** 2 * priority
    weight += priority
    known++
  }
  if (known < (keeper ? 4 : 6)) return null
  const rolePenalty = reference.roles?.length && candidate.roles?.length
    ? overlapPenalty(roleKeys(reference, position), roleKeys(candidate, position), 3) : 0
  const traitPenalty = reference.traits?.length && candidate.traits?.length
    ? flagDistance(reference.traits, candidate.traits) * 1.5 : 0
  const heightPenalty = reference.height && candidate.height ? Math.abs(reference.height - candidate.height) / (keeper ? 10 : 20) : 0
  const weightPenalty = reference.weight && candidate.weight ? Math.abs(reference.weight - candidate.weight) / 24 : 0
  const positionPenalty = !match ? 9 : candidate.position === reference.position ? 0 : 2
  return Math.sqrt(sum / weight) + Math.abs(reference.overall - candidate.overall) * .35
    + positionPenalty + rolePenalty + traitPenalty + heightPenalty + weightPenalty
}
