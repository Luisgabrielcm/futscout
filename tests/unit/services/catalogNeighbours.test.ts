import test from "node:test"
import assert from "node:assert/strict"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { parsePlayerCatalogParams, playerCatalogQuery } from "../../../lib/playerCatalogParams"
import * as navigation from "../../../lib/connectedNavigation"

test("neighbours preserve filters and cross only one bounded adjacent page", async () => {
  const calls: { page: number; pageSize: number; position: string }[] = []
  const module = loadCatalogModule<{ getCatalogNeighbours: (slug: string, context: string, locale: string) => Promise<unknown> }>(
    "services/catalogNeighbours.ts", {
      "./playerService": { getPlayers: async (params: typeof calls[number]) => {
        calls.push(params)
        return { players: params.page === 2 ? [{ slug: "current" }, { slug: "next" }] : [{ slug: "previous" }], totalPages: 3 }
      } },
      "../lib/connectedNavigation": navigation,
      "../lib/playerCatalogParams": { parsePlayerCatalogParams, playerCatalogQuery },
    })
  const result = await module.getCatalogNeighbours("current", "position=MC&page=2&sort=name-asc", "en")
  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    previous: { slug: "previous", context: "position=MC&sort=name-asc" },
    next: { slug: "next", context: "position=MC&page=2&sort=name-asc" },
  })
  assert.equal(calls.length, 2)
  assert.ok(calls.every(call => call.pageSize === 24 && call.position === "MC"))
})

test("exclusion and catalog context reject untrusted identifiers and external origins", () => {
  assert.equal(parsePlayerCatalogParams({ excludeSlug: "https://evil.invalid" }).excludeSlug, undefined)
  assert.equal(parsePlayerCatalogParams({ excludeSlug: "fixture-a" }).excludeSlug, "fixture-a")
  assert.equal(navigation.playerCatalogContext("x".repeat(4001)), "")
  assert.equal(navigation.playerProfileHref("pt", "fixture-a", ""), "/pt/jogadores/fixture-a?catalog=page%3D1")
})
