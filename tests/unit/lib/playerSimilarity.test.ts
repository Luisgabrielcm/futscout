import { test } from "node:test"
import assert from "node:assert/strict"
import { tacticalDistance } from "../../../lib/playerSimilarity"
import { compareHref, replaceComparisonPlayer } from "../../../lib/comparisonNavigation"

const attack = { position: "ATA", id: "target", secondaryPositions: ["SA"], overall: 82,
  attributes: { pace: 88, passing: 75, shooting: 86, dribbling: 80, defending: 29, physical: 78,
    finishing: 90, positioning: 89, shotPower: 86, reactions: 82, composure: 84, sprintSpeed: 90 },
  roles: [41], traits: [1,0,0,0], height: 183, weight: 78 }

test("tactical similarity favors the matching profile over identical overall", () => {
  const close = tacticalDistance(attack, { ...attack, id: "close", overall: 79 })!
  const distant = tacticalDistance(attack, { ...attack, id: "distant", roles: [42],
    attributes: { ...attack.attributes, finishing: 63, positioning: 60, shooting: 65, composure: 30 } })!
  assert(close < distant)
  assert.notEqual(tacticalDistance(attack, { ...attack, id: "secondary", position: "PE", secondaryPositions: ["ATA"] }), null)
  assert.equal(tacticalDistance(attack, { ...attack, id: "keeper", position: "GOL" }), null)
  assert.equal(tacticalDistance(attack, { ...attack, id: "uncertain", attributes: { pace: 82 } }), null)
})

test("goalkeeper comparison uses the five goalkeeper dimensions", () => {
  const keeper = { ...attack, position: "GOL", secondaryPositions: [], attributes: {
    gkDiving: 87, gkHandling: 84, gkKicking: 76, gkPositioning: 82, gkReflexes: 90,
  }}
  const near = tacticalDistance(keeper, { ...keeper, id: "a" })!
  const far = tacticalDistance(keeper, { ...keeper, id: "b", attributes: { ...keeper.attributes, gkDiving: 53 } })!
  assert(near < far)
  assert.equal(tacticalDistance(keeper, { ...attack, id: "c" }), null)
})

test("slot replacement preserves ordering and prevents duplicate selections", () => {
  assert.deepEqual(replaceComparisonPlayer(["a", "b"], 0, "c"), ["c", "b"])
  assert.deepEqual(replaceComparisonPlayer(["a", "b"], 0, "b"), ["a", "b"])
  assert.deepEqual(replaceComparisonPlayer(["a"], 1, "c"), ["a", "c"])
  const href = compareHref("en", ["a", "c"], { context: "REAL", catalog: "position=ATA&sort=age-asc&fcIq=41&fcIqLevel=plus",
    slot: 1, alternatives: "free", query: "andre" })
  const url = new URL(href, "https://example.com")
  assert.equal(url.searchParams.get("context"), "REAL")
  const catalog = new URLSearchParams(url.searchParams.get("catalog")!)
  assert.equal(catalog.get("position"), "ATA")
  assert.equal(catalog.get("sort"), "age-asc")
  assert.equal(catalog.get("fcIqLevel"), "plus")
  assert.equal(url.searchParams.get("players"), "a,c")
  assert.equal(url.searchParams.get("alternatives"), "free")
})
