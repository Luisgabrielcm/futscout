import assert from "node:assert/strict"
import test from "node:test"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

const base = { position: "ATA", positions: ["ATA", "PE"], available: true, overall: 91, potential: 94, attributes: {} }
const rows = [
  { ...base, playerId: "reference" },
  { ...base, playerId: "candidate-1", overall: 88, potential: 95 },
  { ...base, playerId: "candidate-2", overall: 87, potential: 93, position: "PE" },
  { ...base, playerId: "candidate-3", overall: 90, potential: 96, position: "ZAG", positions: ["ZAG"] },
  { ...base, playerId: "candidate-4", overall: 70, potential: 97 },
  { ...base, playerId: "candidate-5", overall: 89, potential: 92 },
  { ...base, playerId: "candidate-6", overall: 85, potential: 94 },
]
const price: Record<string, number> = { "candidate-1": 150, "candidate-2": 90, "candidate-3": 30,
  "candidate-4": 20, "candidate-5": 220, "candidate-6": 50 }

type Override = { position?: string; secondaryPositions?: string[]; baseOverall?: number; marketValue?: number }
function reader(real: Record<string, Override> = {}, published: Record<string, Override> = {},
  selectionRows = rows, prices: Record<string, number> = price) {
  const { getPlayerAlternatives } = loadCatalogModule<typeof import("../../../services/playerAlternatives.server")>(
    "services/playerAlternatives.server.ts", {
      "server-only": {},
      "../lib/playerSimilarity": { tacticalDistance: (a: { id: string }, b: { id: string }) => a.id === b.id ? null : Number(b.id.split("-")[1]) },
      "../lib/similarGamePlayers": { gameComparisonPositions: () => ({ positions: ["ATA", "PE"], related: ["ZAG"] }) },
      "../lib/snapshotPositionIndex": { snapshotPositionIndex: (candidates: unknown[]) => () => candidates },
      "../lib/fc27PlayStyleSemantics": { FC27_TRAIT_FIELDS: [], explicitPlayStyle: () => ({}) },
      "../lib/fc27OfficialPlayStyleMasks.json": [],
      "../lib/selectedEaCatalog.server": { selectedEaCatalog: () => ({ players: Object.fromEntries(selectionRows.map(row => [row.playerId, row])) }) },
      "../lib/realEconomicGameFallback": { gameMarketReferenceEur: () => undefined },
      "./playerService": { getPlayers: async (params: { membershipContext: string }, scope: { playerIds: string[]; skipEconomics?: boolean }) => ({
        players: [...scope.playerIds].reverse().map(id => ({ id, slug: id, name: id, position: selectionRows.find(row => row.playerId === id)!.position,
          secondaryPositions: selectionRows.find(row => row.playerId === id)!.positions,
          baseOverall: selectionRows.find(row => row.playerId === id)!.overall,
          age: 25, potential: selectionRows.find(row => row.playerId === id)!.potential, marketValue: prices[id],
          ...(params.membershipContext === 'REAL' ? real[id] : {}), ...(!scope.skipEconomics ? published[id] : {}) })) }) },
    })
  return getPlayerAlternatives
}

const reference = { id: "reference", slug: "reference", name: "Reference", position: "ATA", age: 28,
  potential: 94, marketValue: 200, marketValueReadState: "READY" as const }

test("highest potential returns multiple eligible candidates in descending potential order", async () => {
  const result = await reader()(reference, "pt", "GAME", "potential")
  assert.deepEqual(result.map(row => row.id), ["candidate-4", "candidate-3", "candidate-1", "candidate-6", "candidate-2", "candidate-5"])
  assert(result.length > 1)
})

test("cheaper alternatives require shared position and comparable OVR as well as a lower value", async () => {
  const result = await reader()(reference, "pt", "GAME", "cheaper")
  assert.deepEqual(result.map(row => row.id), ["candidate-6", "candidate-2", "candidate-1"])
  assert(result.every(row => row.marketValue !== null && row.marketValue < reference.marketValue))
})

test("a very cheap but less similar player cannot displace the closest affordable alternatives", async () => {
  const more = Array.from({ length: 9 }, (_, index) => ({ ...base, playerId: `candidate-${index + 7}`, overall: 88, potential: 90 }))
  const prices = { ...price, ...Object.fromEntries(more.map(row => [row.playerId, row.playerId === 'candidate-15' ? 1 : 120])) }
  const result = await reader({}, {}, [...rows, ...more], prices)(reference, 'pt', 'GAME', 'cheaper')
  assert.equal(result.length, 8)
  assert(!result.some(row => row.id === 'candidate-15'))
  assert(result.every(row => row.marketValue !== null && row.marketValue < reference.marketValue))
  const amounts = result.map(row => row.marketValue!)
  assert.deepEqual(amounts, [...amounts].sort((a, b) => a - b))
})

test("Real cheaper candidates use displayed Real positions instead of hidden EA positions", async () => {
  const result = await reader({
    'candidate-1': { position: 'ZAG', secondaryPositions: ['ZAG'] },
    'candidate-3': { position: 'ATA', secondaryPositions: ['ATA'] },
  })({ ...reference, secondaryPositions: ['PE'], baseOverall: 91 }, 'pt', 'REAL', 'cheaper')
  assert.deepEqual(result.map(row => row.id), ['candidate-3', 'candidate-6', 'candidate-2'])
  assert(result.every(row => (['ATA', 'PE'] as const).some(position => [row.position, ...row.secondaryPositions].includes(position))))
})

test("final cards are checked again and ordered by the values actually published", async () => {
  const result = await reader({}, {
    'candidate-1': { marketValue: 250 },
    'candidate-6': { marketValue: 180 },
    'candidate-2': { marketValue: 100 },
  })(reference, 'en', 'GAME', 'cheaper')
  assert.deepEqual(result.map(row => [row.id, row.marketValue]), [['candidate-2', 100], ['candidate-6', 180]])
})

test("a final card with an incompatible displayed position is not returned", async () => {
  const result = await reader({}, { 'candidate-6': { position: 'ZAG', secondaryPositions: ['ZAG'] } })(reference, 'en', 'REAL', 'cheaper')
  assert.deepEqual(result.map(row => row.id), ['candidate-2', 'candidate-1'])
})
