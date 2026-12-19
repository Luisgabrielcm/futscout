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
    $queryRaw: async (args: {params: {pageSize: number}; scope?: {featured?: string}}) => {
      calls.push({ kind: "rank", args })
      rawCalls += 1
      const bounds = [[0, 8], [8, 12], [12, 16], [16, 20]][rawCalls - 1]
      return ids.slice(...bounds).map(id => ({ id }))
    },
  }
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": { prisma },
    "../lib/playerCatalogParams": params,
    "../lib/playerCatalogOrder": order,
    "../mappers/mapDatabasePlayer": { mapDatabasePlayer: (row: { id: string }) => ({ id: row.id, club: null }) },
    "../lib/futscoutPotential/read": { futscoutPotentialReadSelect: {}, readFutscoutPotential: () => ({}) },
    "../lib/futscoutPotential/catalog": { potentialPageSql: (params: unknown, scope: unknown) => ({ params, scope }) },
    "../lib/economicData/read": { economicMarketValueReadSelect: {}, readEconomicMarketValue: () => ({}) },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getFeaturedPlayers()
  assert.deepEqual(Array.from(result, player => player.id), ids)
  assert.equal(calls.filter(call => call.kind === "ids").length, 0)
  assert.equal(calls.filter(call => call.kind === "rows").length, 1)
  assert.equal(rawCalls, 4)
  assert.deepEqual(JSON.parse(JSON.stringify(calls.filter(call => call.kind === "rank").map(({ args }) => args))), [
    { params: { sort:"overall-desc", pageSize:8 } },
    { params: { minOverall:84, sort:"overall-desc", pageSize:4 }, scope:{ featured:"form" } },
    { params: { minOverall:80, maxValue:50_000_000, sort:"value-asc", pageSize:4 }, scope:{ featured:"bargain" } },
    { params: { minPotential:87, sort:"potential-desc", pageSize:4 } },
  ])
})
