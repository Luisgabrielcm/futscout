import "server-only"
import type { Locale } from "../lib/i18n"
import { type AlternativeMode, type ComparisonContext } from "../lib/comparisonNavigation"
import { tacticalDistance } from "../lib/playerSimilarity"
import { gameComparisonPositions } from "../lib/similarGamePlayers"
import { snapshotPositionIndex } from "../lib/snapshotPositionIndex"
import { explicitPlayStyle, FC27_TRAIT_FIELDS } from "../lib/fc27PlayStyleSemantics"
import playStyleMasks from "../lib/fc27OfficialPlayStyleMasks.json"
import { selectedEaCatalog, type SelectedEaRow } from "../lib/selectedEaCatalog.server"
import { confirmedEconomicFreeAgent } from "../lib/publicEconomicOverlay"
import { gameMarketReferenceEur } from "../lib/realEconomicGameFallback"
import { parsePlayerCatalogParams } from "../lib/playerCatalogParams"
import { getPlayers } from "./playerService"
import type { Player } from "../types/player"

type Reference = Pick<Player, "id" | "age" | "potential" | "marketValue"> & {
  marketValueReadState?: Player["marketValueReadState"]
  position?: string
  secondaryPosition?: string
  secondaryPositions?: readonly string[]
  baseOverall?: number
}
const approvedMasks = FC27_TRAIT_FIELDS.map(field => playStyleMasks.map(explicitPlayStyle)
  .reduce((mask, style) => style.field === field ? mask | style.mask : mask, 0))
const profiles = new WeakMap<object, Map<string, SelectedEaRow>>()
const scoreIndexes = new WeakMap<Map<string, SelectedEaRow>, Map<string, Map<string, number>>>()
const tacticalIndexes = new WeakMap<Map<string, SelectedEaRow>, ReturnType<typeof snapshotPositionIndex<ReturnType<typeof features>>>>()

function currentRows() {
  const selection = selectedEaCatalog()
  if (!selection) return new Map<string, SelectedEaRow>()
  const cached = profiles.get(selection)
  if (cached) return cached
  const index = new Map(Object.values(selection.players).map(row => [row.playerId, row]))
  profiles.set(selection, index)
  return index
}

function features(row: SelectedEaRow) {
  return {
    id: row.playerId, position: row.position ?? "", secondaryPositions: row.positions,
    overall: row.overall ?? 0, attributes: row.attributes, roles: row.roles, traits: row.gameTraitFlags?.map((value, index) => value & approvedMasks[index]),
    height: row.height, weight: row.weight,
  }
}

export function alternativeMarketEur(player: Reference, context: ComparisonContext, row?: SelectedEaRow) {
  if (player.marketValue !== null) return player.marketValue
  return context === "GAME" && row && player.marketValueReadState === "MISSING_CURRENT" ? gameMarketReferenceEur(row) : undefined
}

function tacticalScores(indexed: Map<string, SelectedEaRow>, original: SelectedEaRow) {
  let cache = scoreIndexes.get(indexed)
  if (!cache) scoreIndexes.set(indexed, cache = new Map())
  const saved = cache.get(original.playerId)
  if (saved) return saved
  const source = features(original)
  const scores = new Map<string, number>()
  let candidates = tacticalIndexes.get(indexed)
  if (!candidates) {
    candidates = snapshotPositionIndex(Array.from(indexed.values()).filter(row => row.available && row.overall !== null).map(features))
    tacticalIndexes.set(indexed, candidates)
  }
  const { positions, related } = gameComparisonPositions(source)
  for (const candidate of candidates([...positions, ...related], source.overall - 14, source.overall + 14)) {
    const distance = tacticalDistance(source, candidate)
    if (distance !== null) scores.set(candidate.id, distance)
  }
  if (cache.size >= 24) cache.delete(cache.keys().next().value!)
  cache.set(original.playerId, scores)
  return scores
}

export async function getPlayerAlternatives(reference: Reference, locale: Locale, context: ComparisonContext, mode: AlternativeMode) {
  const indexed = currentRows()
  const original = indexed.get(reference.id)
  if (!original?.position || original.overall === null) return []
  const price = alternativeMarketEur(reference, context, original)
  if (mode === "cheaper" && (!price || price < 0)) return []
  if (mode === "younger" && reference.age === null) return []
  const cutoff = new Date()
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - (reference.age ?? 0))
  const cutoffDate = cutoff.toISOString().slice(0, 10)
  const distances = new Map<string, number>()
  const matchingPositions = new Set<string>(context === "REAL" && reference.position
    ? [reference.position, ...(reference.secondaryPositions ?? []), ...(reference.secondaryPosition ? [reference.secondaryPosition] : [])]
    : [original.position, ...original.positions])
  const referenceOverall = reference.baseOverall ?? original.overall
  const comparable = (player: Player) => Number.isFinite(player.baseOverall) && Math.abs(player.baseOverall - referenceOverall) <= 8 &&
    [player.position, ...(player.secondaryPositions ?? []), ...(player.secondaryPosition ? [player.secondaryPosition] : [])].some(position => matchingPositions.has(position))
  for (const [id, distance] of tacticalScores(indexed, original)) {
    const row = indexed.get(id)!
    if (mode === "free" && context === "GAME" && !row.gameFreeAgent) continue
    // Higher potential is a ranking of comparable players, not an impossible
    // promise to exceed an already exceptional reference score.
    if (mode === "potential" && row.potential === null) continue
    if (mode === "cheaper" && context === "GAME" && (row.overall === null || Math.abs(row.overall - referenceOverall) > 8 ||
      ![row.position, ...row.positions].some(position => matchingPositions.has(position ?? "")))) continue
    if (mode === "younger") {
      const born = context === "GAME" ? row.gameBirthDate ?? row.birthDate : row.birthDate
      if (born <= cutoffDate) continue
    }
    distances.set(id, distance)
  }
  const ids = [...distances.keys()].sort((a,b) => mode === "potential"
    ? (indexed.get(b)?.potential ?? -1) - (indexed.get(a)?.potential ?? -1) || distances.get(a)! - distances.get(b)! || a.localeCompare(b)
    : distances.get(a)! - distances.get(b)! || a.localeCompare(b))
  const query = async (playerIds: string[], position?: Player["position"]) => {
    if (!playerIds.length) return []
    const { players } = await getPlayers({ membershipContext: context, position, pageSize: playerIds.length,
      clubState: mode === "free" ? "FREE_AGENT" : undefined }, { locale, publicSearch: true, playerIds, skipEconomics: true })
    return players
  }
  let candidates: Player[]
  if (mode === "free" && context === "REAL") {
    const position = parsePlayerCatalogParams({ position: original.position }).position
    const { players } = await getPlayers({ membershipContext: context, position, clubState: "FREE_AGENT", pageSize: 60 },
      { locale, publicSearch: true, skipEconomics: true })
    candidates = players
  } else {
    candidates = await query(ids.slice(0, mode === "similar" ? 12 : mode === "cheaper" ? 80 : 60))
  }
  const ranked = candidates.map(player => {
    const row = indexed.get(player.id)
    // Real cards retain their own positions and level. EA-only positions must
    // not make a Real candidate eligible and disappear on the displayed card.
    return row && !(context === "REAL" && mode === "cheaper") ? { ...player, position: row.position ?? player.position, secondaryPositions: row.positions,
      baseOverall: row.overall ?? player.baseOverall, potential: row.potential ?? player.potential } : player
  }).filter(player => {
    if (!distances.has(player.id)) return false
    if (mode === "cheaper") {
      const amount = alternativeMarketEur(player, context, indexed.get(player.id))
      return comparable(player) && amount !== undefined && Number.isFinite(amount) && amount >= 0 && amount < price!
    }
    if (mode === "younger") return reference.age !== null && player.age !== null && player.age < reference.age
    if (mode === "free") return confirmedEconomicFreeAgent(player, context)
    return true
  }).sort((a,b) => mode === "potential"
    ? (b.potential ?? -1) - (a.potential ?? -1) || distances.get(a.id)! - distances.get(b.id)! || a.id.localeCompare(b.id)
    : mode === "cheaper"
      ? (alternativeMarketEur(a, context, indexed.get(a.id)) ?? Infinity) -
          (alternativeMarketEur(b, context, indexed.get(b.id)) ?? Infinity) ||
        distances.get(a.id)! - distances.get(b.id)! || a.id.localeCompare(b.id)
    : distances.get(a.id)! - distances.get(b.id)! || a.id.localeCompare(b.id)).slice(0, 8)
  if (!ranked.length) return []
  // Only hydrate the eight displayed cards, using the same economic projection
  // as the main catalog. Keep the existing tactical ranking and query context.
  const { players: fullCards } = await getPlayers({ membershipContext: context, pageSize: ranked.length },
    { locale, publicSearch: true, playerIds: ranked.map(player => player.id) })
  const byId = new Map(fullCards.map(player => [player.id, player]))
  return ranked.flatMap(player => {
    const card = byId.get(player.id)
    if (!card) return []
    if (mode === "cheaper") {
      const amount = alternativeMarketEur(card, context, indexed.get(card.id))
      if (!comparable(card) || amount === undefined || !Number.isFinite(amount) || amount < 0 || amount >= price!) return []
    }
    return [card]
  }).sort((a,b) => mode === "cheaper"
    ? alternativeMarketEur(a, context, indexed.get(a.id))! - alternativeMarketEur(b, context, indexed.get(b.id))!
    : 0)
}
