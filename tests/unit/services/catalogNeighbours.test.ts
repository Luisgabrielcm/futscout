import test from "node:test"
import assert from "node:assert/strict"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { parsePlayerCatalogParams, playerCatalogQuery } from "../../../lib/playerCatalogParams"
import * as navigation from "../../../lib/connectedNavigation"

test("neighbours preserve filters and cross only one bounded adjacent page", async () => {
  const calls: { page: number; pageSize: number; position: string }[] = []
  const loaded = loadCatalogModule<{ getCatalogNeighbours: (slug: string, context: string, locale: string) => Promise<unknown> }>(
    "services/catalogNeighbours.ts", {
      "./playerService": { getPlayerNavigationPage: async (params: typeof calls[number]) => {
        calls.push(params)
        return { slugs: params.page === 2 ? ["current", "next"] : ["previous"], totalPages: 3 }
      } },
      "../lib/connectedNavigation": navigation,
      "../lib/playerCatalogParams": { parsePlayerCatalogParams, playerCatalogQuery },
    })
  const result = await loaded.getCatalogNeighbours("current", "position=MC&page=2&sort=name-asc", "en")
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
  assert.equal(navigation.playerProfileHref("pt", "fixture-a", "page=1"), "/pt/jogadores/fixture-a?catalog=page%3D1")
})

test("direct access and disappeared results never guess another player's neighbours", async () => {
  let calls = 0
  const loaded = loadCatalogModule<{ getCatalogNeighbours: (slug: string, context: string, locale: string) => Promise<unknown> }>(
    "services/catalogNeighbours.ts", {
      "./playerService": { getPlayerNavigationPage: async () => {
        calls++
        return { slugs: ["different"], totalPages: 2 }
      } },
      "../lib/connectedNavigation": navigation,
      "../lib/playerCatalogParams": { parsePlayerCatalogParams, playerCatalogQuery },
    })
  assert.equal(await loaded.getCatalogNeighbours("missing", "", "pt"), null)
  assert.equal(calls, 0)
  assert.equal(await loaded.getCatalogNeighbours("missing", "position=MC", "pt"), null)
  assert.equal(calls, 1)
})

test("default catalogue keeps a valid context across page two -> one -> two", async () => {
  const calls: number[] = []
  const first = Array.from({ length: 24 }, (_, index) => ({ slug: `page-one-${index + 1}` }))
  const loaded = loadCatalogModule<typeof import("../../../services/catalogNeighbours")>("services/catalogNeighbours.ts", {
    "./playerService": { getPlayerNavigationPage: async (params: { page: number; pageSize: number }) => {
      calls.push(params.page)
      assert.equal(params.pageSize, 24)
      return { slugs: params.page === 1 ? first.map(player => player.slug) : ["page-two-first"], totalPages: 2 }
    } },
    "../lib/connectedNavigation": navigation,
    "../lib/playerCatalogParams": { parsePlayerCatalogParams, playerCatalogQuery },
  })
  const second = await loaded.getCatalogNeighbours("page-two-first", "page=2", "pt")
  assert.equal(second?.previous?.context, "page=1")
  assert.equal(navigation.playerProfileHref("pt", second!.previous!.slug, second!.previous!.context),
    "/pt/jogadores/page-one-24?catalog=page%3D1")
  const previous = await loaded.getCatalogNeighbours(second!.previous!.slug, second!.previous!.context, "pt")
  assert.equal(previous?.next?.slug, "page-two-first")
  assert.equal(previous?.next?.context, "page=2")
  assert.deepEqual(calls, [2, 1, 1, 2])
})
