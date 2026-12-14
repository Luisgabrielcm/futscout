import assert from "node:assert/strict"
import test from "node:test"
import type { Prisma } from "../../../app/generated/prisma/client"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

for (const sort of ["potential-asc", "potential-desc", "value-asc", "value-desc"] as const) {
  test(`${sort}: exclusion reaches both the count and SQL page before LIMIT/OFFSET`, async () => {
    const row = catalogPlayer({ id: "other", slug: "fixture-other" })
    let counts = 0, rankedPages = 0
    const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
      "server-only": {}, "../lib/prisma": { prisma: {
        player: {
          count: async (args: { where: { slug: { not: string } } }) => {
            counts++
            assert.equal(args.where.slug.not, "fixture-origin")
            return 3
          },
          findMany: async (args: { where: { id: { in: string[] } } }) => {
            assert.deepEqual(Array.from(args.where.id.in), [row.id])
            return [row]
          },
        },
        $queryRaw: async (query: Prisma.Sql) => {
          rankedPages++
          assert.match(query.sql, /p\.slug<>\?/)
          assert.ok(query.values.includes("fixture-origin"))
          assert.ok(query.sql.indexOf("p.slug<>") < query.sql.indexOf("LIMIT"))
          assert.deepEqual(query.values.slice(-2), [2, 2])
          return [{ id: row.id }]
        },
      } },
      "../mappers/mapDatabasePlayer": mapper, "../lib/playerCatalogParams": params, "../lib/playerCatalogOrder": order,
      "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
    })
    const page = await service.getPlayers({ excludeSlug: "fixture-origin", sort, page: 2, pageSize: 2 })
    assert.equal(page.total, 3)
    assert.equal(page.totalPages, 2)
    assert.deepEqual(Array.from(page.players, player => player.slug), ["fixture-other"])
    assert.equal(counts, 1)
    assert.equal(rankedPages, 1)
  })
}
