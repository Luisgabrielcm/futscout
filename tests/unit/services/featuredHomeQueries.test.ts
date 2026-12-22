import assert from "node:assert/strict"
import { test } from "node:test"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

test("featured home ranks four sources but hydrates each player once", async () => {
  const ids = Array.from({ length: 20 }, (_, index) => `p${index}`)
  const calls: string[] = []
  const featuredQuery = { name: "featured" }
  const prisma = {
    player: {
      findMany: async (args: { where: { id: { in: string[] }; eaImportVisibility: string } }) => {
        calls.push("rows")
        assert.equal(args.where.eaImportVisibility, "PUBLIC")
        assert.deepEqual(Array.from(args.where.id.in), ids)
        return [...ids].reverse().map(id => ({ id, club: null }))
      },
    },
    $queryRaw: async (query: unknown) => {
      assert.equal(query, featuredQuery)
      calls.push("rank")
      return [{ ids: [...ids.slice(0, 8), ids[0], ...ids.slice(8)] }]
    },
  }
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": { prisma },
    "../lib/playerCatalogParams": params,
    "../lib/playerCatalogOrder": order,
    "../mappers/mapDatabasePlayer": { mapDatabasePlayer: (row: { id: string }) => ({ id: row.id, club: null }) },
    "../lib/futscoutPotential/read": { futscoutPotentialReadSelect: {}, readFutscoutPotential: () => ({}) },
    "../lib/futscoutPotential/catalog": { featuredPlayerIdsSql: () => featuredQuery },
    "../lib/economicData/read": { economicMarketValueReadSelect: {}, readEconomicMarketValue: () => ({}) },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getFeaturedPlayers()
  assert.deepEqual(Array.from(result, player => player.id), ids)
  assert.deepEqual(calls, ["rank", "rows"])
})
