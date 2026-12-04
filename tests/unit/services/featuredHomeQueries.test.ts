import assert from "node:assert/strict"
import { test } from "node:test"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

test("featured home ranks four sources but hydrates each player once", async () => {
  const ids = Array.from({ length: 20 }, (_, index) => `p${index}`)
  const calls: { kind: string; args: unknown }[] = []
  let rawCalls = 0
  const prisma = {
    player: {
      findMany: async (args: { select?: { id: boolean }; where?: { id?: { in?: string[] } } }) => {
        calls.push({ kind: args.select ? "ids" : "rows", args })
        if (args.select) return (calls.filter(call => call.kind === "ids").length % 2 === 1 ? ids.slice(0, 8) : ids.slice(8, 12)).map(id => ({ id }))
        return (args.where?.id?.in ?? []).map(id => ({ id, club: null }))
      },
    },
    $queryRaw: async () => {
      rawCalls += 1
      return (rawCalls % 2 === 1 ? ids.slice(12, 16) : ids.slice(16, 20)).map(id => ({ id }))
    },
  }
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": { prisma },
    "../lib/playerCatalogParams": params,
    "../lib/playerCatalogOrder": order,
    "../mappers/mapDatabasePlayer": { mapDatabasePlayer: (row: { id: string }) => ({ id: row.id, club: null }) },
    "../lib/futscoutPotential/read": { futscoutPotentialReadSelect: {}, readFutscoutPotential: () => ({}) },
    "../lib/economicData/read": { economicMarketValueReadSelect: {}, readEconomicMarketValue: () => ({}) },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getFeaturedPlayers()
  assert.deepEqual(Array.from(result, player => player.id), ids)
  assert.equal(calls.filter(call => call.kind === "ids").length, 2)
  assert.equal(calls.filter(call => call.kind === "rows").length, 1)
  assert.equal(rawCalls, 2)
})
