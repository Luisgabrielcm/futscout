import assert from "node:assert/strict"
import { test } from "node:test"
import { parseSquads, squadSlots, SQUAD_FORMATIONS, SQUAD_PLAYER_LIMIT, updateSquad, arrangeSquad, type Squad } from "../../../lib/squadBuilder"
import { createScoutWorkspace, parseWorkspace, resumeWorkspaceArea, workspaceRoute } from "../../../lib/scoutWorkspace"

const empty = (): Squad => ({ id: "first", name: "Team", context: "GAME", formation: "4-3-3", players: [], lineup: {} })

test("all formations contain eleven distinct slots and a single keeper", () => {
  for (const formation of Object.keys(SQUAD_FORMATIONS) as Squad["formation"][]) {
    const slots = squadSlots(formation).flat()
    assert.equal(slots.length, 11)
    assert.equal(new Set(slots.map(slot => slot.id)).size, 11)
    assert.equal(slots.filter(slot => slot.position === "GOL").length, 1)
  }
})

test("assignment swaps starters, retains reserves and never duplicates players", () => {
  let squad = updateSquad(empty(), { type: "add", slug: "first-player", slot: "0-0" })
  squad = updateSquad(squad, { type: "add", slug: "second-player", slot: "0-1" })
  squad = updateSquad(squad, { type: "assign", slug: "second-player", slot: "0-0" })
  assert.deepEqual(squad.lineup, { "0-0": "second-player", "0-1": "first-player" })
  squad = updateSquad(squad, { type: "assign", slug: "first-player" })
  assert.equal(squad.players.length, 2)
  assert.deepEqual(squad.lineup, { "0-0": "second-player" })
  assert.deepEqual(updateSquad(squad, { type: "add", slug: "https://invalid" }), squad)
  assert.deepEqual(updateSquad(squad, { type: "assign", slug: "first-player", slot: "invalid" }), squad)
  squad = updateSquad(squad, { type: "remove", slug: "second-player" })
  assert.deepEqual(squad.lineup, {})
})

test("changing formation preserves the roster and only maps compatible slot labels", () => {
  const squad = { ...empty(), players: ["keeper", "winger"], lineup: { "3-0": "keeper", "0-0": "winger" } }
  const next = updateSquad(squad, { type: "formation", formation: "4-4-2" })
  assert.deepEqual(next.players, squad.players)
  assert.equal(next.lineup["3-0"], "keeper")
  assert(!Object.values(next.lineup).includes("winger"))
  assert.equal(squad.lineup["0-0"], "winger")
})

test("position matching uses secondary positions and reassigns versatile players for maximum coverage", () => {
  const squad = { ...empty(), players: ["versatile", "striker", "keeper", "unknown"] }
  const next = arrangeSquad(squad, [
    { slug: "versatile", position: "ATA", secondaryPositions: ["PE"] },
    { slug: "striker", position: "ATA" }, { slug: "keeper", position: "GOL" },
    { slug: "unknown", position: "INVALID" },
  ])
  assert.equal(next.lineup["0-0"], "versatile")
  assert.equal(next.lineup["0-1"], "striker")
  assert.equal(next.lineup["3-0"], "keeper")
  assert.equal(Object.values(next.lineup).length, 3)
})

test("untrusted browser data is bounded and duplicate placements are rejected", () => {
  const input = { ...empty(), players: ["one", "one", "two", "//evil"], lineup: { "0-0": "one", "0-1": "one", "99": "two", "0-2": "missing" } }
  const [squad] = parseSquads([input, input])
  assert.deepEqual(squad.players, ["one", "two"])
  assert.deepEqual(squad.lineup, { "0-0": "one" })
  assert.equal(parseSquads([input, input]).length, 1)
  const full = updateSquad(empty(), { type: "import", players: Array.from({ length: SQUAD_PLAYER_LIMIT + 5 }, (_, i) => `player-${i}`) })
  assert.equal(full.players.length, SQUAD_PLAYER_LIMIT)
  assert.equal(updateSquad(full, { type: "add", slug: "extra" }).players.length, SQUAD_PLAYER_LIMIT)
})

test("squads survive reload, language changes and navigation without changing favorites, searches or context", () => {
  let raw: string | null = null
  const storage = () => ({ getItem: () => raw, setItem: (_key: string, next: string) => { raw = next } })
  const store = createScoutWorkspace(storage)
  store.saveList("favorites", "Keepers")
  store.saveSearch("search", "Young", "membershipContext=GAME&sort=age-asc")
  store.createSquad("game", "My club", "GAME")
  store.createSquad("real", "Real squad", "REAL")
  store.updateSquad("game", { type: "add", slug: "one", slot: "0-1" })
  store.visit("/pt/elencos?context=GAME&squad=game&players=one")
  store.visit("/en/favoritos?context=REAL")
  const reloaded = parseWorkspace(createScoutWorkspace(storage).snapshot())
  assert.equal(reloaded.squads[0].lineup["0-1"], "one")
  assert.equal(reloaded.squads[1].players.length, 0)
  assert.match(resumeWorkspaceArea(reloaded, "/elencos"), /context=GAME/)
  assert.match(resumeWorkspaceArea(reloaded, "/favoritos"), /context=REAL/)
  assert.equal(reloaded.squads[1].context, "REAL")
  assert.equal(reloaded.lists.length, 1)
  assert.equal(reloaded.searches.length, 1)
  assert.match(resumeWorkspaceArea({ ...reloaded, context: "GAME" }, "/elencos"), /context=GAME&squad=game&players=one/)
  assert.equal(workspaceRoute("/en/elencos/private"), null)
  assert.equal(parseWorkspace(JSON.stringify({ lists: [] })).squads.length, 0)
})

test("squad persistence degrades safely when local storage is unavailable", () => {
  const store = createScoutWorkspace(() => { throw Error("blocked") })
  store.createSquad("local", "Session", "REAL")
  store.updateSquad("local", { type: "import", players: ["one", "two"] })
  assert.deepEqual(parseWorkspace(store.snapshot()).squads[0].players, ["one", "two"])
  store.removeSquad("local")
  assert.deepEqual(parseWorkspace(store.snapshot()).squads, [])
})


test("general catalogue addition preserves every starter until an explicit position assignment", () => {
  const squad = { ...empty(), players: ["starter", "reserve"], lineup: { "0-0": "starter" } }
  const added = updateSquad(squad, { type: "add", slug: "new-candidate" })
  assert.deepEqual(added.lineup, squad.lineup)
  assert.deepEqual(added.players, ["starter", "reserve", "new-candidate"])
  assert.deepEqual(updateSquad(added, { type: "add", slug: "new-candidate" }), added)
  const assigned = updateSquad(added, { type: "assign", slug: "new-candidate", slot: "0-0" })
  assert.deepEqual(assigned.lineup, { "0-0": "new-candidate" })
  assert.deepEqual(assigned.players, added.players)
})
