import assert from "node:assert/strict"
import { test } from "node:test"
import type { Prisma } from "../../../app/generated/prisma/client"
import * as selections from "../../../lib/playerSelections"
import { calculateAge, mapPlayStyles } from "../../../mappers/mapDatabasePlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import * as fc27Economics from "../../../lib/fc27Economics"
import { readCatalogueQuery } from "../../../lib/prismaReadOnly"

const row = (slug: string) => ({
  id: slug, slug, name: slug, position: "MC", dateOfBirth: null, imageUrl: null,
  nationality: slug === "a" ? "Germany" : null, secondaryPosition: null, secondaryPositions: slug === "a" ? ["MEI", "VOL"] : [],
  officialOverall: 80, dynamicOverall: null, potential: null, marketValue: null, form: null,
  club: null, attributes: null,
})
function fixture(enabled = false, dependencies: Record<string, unknown> = {}) {
  const reads: Prisma.PlayerFindManyArgs[] = []
  const service = loadCatalogModule<typeof import("../../../services/playerSelectionService")>("services/playerSelectionService.ts", {
    "server-only": {}, "../lib/prisma": { prisma: { player: {
      findMany: async (args: Prisma.PlayerFindManyArgs) => { reads.push(args); return [row("a"), row("b")] },
    } } },
    "../lib/playerSelections": selections, "../mappers/mapDatabasePlayer": { calculateAge, mapPlayStyles },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
    "../lib/fc27Economics": { ...fc27Economics, FC27_POLICY: fc27Economics.fc27ReleaseGate(enabled) },
    "../lib/prismaReadOnly": { readCatalogueQuery, withPrismaReadOnly: async (_db: unknown, read: (tx: unknown) => Promise<unknown>) => read("read-only-tx") },
    "./fc27EconomicRead.server": { readFC27EconomicBatch: async (tx: unknown, ids: string[], context: string) => {
      assert.equal(tx, "read-only-tx"); assert.equal(context, "GAME"); assert.deepEqual(Array.from(ids), ["a", "b"])
      return new Map([["a", { salary: { amount: 123456, currency: "EUR", period: "WEEK" }, contractYear: 2029, clause: { status: "UNKNOWN", amount: null, currency: null }, source: "EA SPORTS FC 27" }]])
    } },
    ...dependencies,
  })
  return { service, reads }
}

test("Real comparison resolves joint references only for selected EA identities", async () => {
  const scopes: unknown[] = []
  const f = fixture(false, {
    "../lib/prisma": { prisma: { player: { findMany: async () => [{ ...row("a"), externalId: "233927" }] } } },
    "../lib/jointTransferContexts": { jointReadConfiguration: () => ({ source: "INLINE" }) },
    "./clubMembershipCatalog.server": { readDirectoryJointSelections: () => { throw Error("UNSCOPED_JOINT_READ") } },
    "./jointTransferRead.server": { readJointTransferSelections: async (ids: unknown) => { scopes.push(ids); return new Map() } },
    "./playerService": { getPlayers: async (_params: unknown, scope: { playerIds: string[] }) => {
      assert.deepEqual(Array.from(scope.playerIds), ["a"])
      return { players: [] }
    } },
  })
  const players = await f.service.getContextualSelectedPlayers(["a"], 2, "en", "REAL")
  assert.deepEqual(JSON.parse(JSON.stringify(scopes)), [["233927"]])
  assert.equal(players[0].id, "a")
  assert.equal(players[0].baseOverall, 80)
  assert.equal(players[0].transferContext, "REAL")
})

test("enabled comparison reads Game FC27 through the read-only wrapper and preserves market absence", async () => {
  const result = await fixture(true).service.getSelectedPlayers(["a", "b"], 2, "en")
  assert.match(result[0].careerEconomicCells?.salary?.value ?? "", /123,456\/week/)
  assert.equal(result[0].careerEconomicCells?.contract?.value, "2029")
  assert.equal(result[0].careerEconomicCells?.clause, null)
  assert.equal(result[0].marketValue, null)
  assert.equal(result[1].careerEconomicCells?.salary, null)
})

test("comparison resolves two players in one bounded IN query and restores URL order", async () => {
  const f = fixture()
  const result = await f.service.getSelectedPlayers(["b", "a", "c"], 2)
  assert.equal(f.reads.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(f.reads[0].where)), { eaImportVisibility: "PUBLIC", slug: { in: ["b", "a"] } })
  assert.equal(f.reads[0].take, 2)
  assert.deepEqual(Array.from(result, (player) => player.slug), ["b", "a"])
  assert.equal(f.reads[0].include, undefined)
  // The publication policy requires the authoritative EA identity, not a name.
  assert.equal(f.reads[0].select?.externalId, true)
  assert.equal(f.reads[0].select?.realLifeStats, undefined)
})

test("selection service avoids DB calls for an empty or invalid selection", async () => {
  const f = fixture()
  assert.equal((await f.service.getSelectedPlayers([])).length, 0)
  assert.equal((await f.service.getSelectedPlayers(["../bad"])).length, 0)
  assert.equal(f.reads.length, 0)
})

test('identical concurrent contextual selections share work, while completed reads remain fresh',async()=>{
  const f=fixture()
  await Promise.all(Array.from({length:8},()=>f.service.getContextualSelectedPlayers(['a','b'],2,'pt','GAME')))
  assert.equal(f.reads.length,1)
  await f.service.getContextualSelectedPlayers(['a','b'],2,'pt','GAME')
  assert.equal(f.reads.length,2)
  await f.service.getContextualSelectedPlayers(['a','b'],2,'en','GAME')
  assert.equal(f.reads.length,3)
})

test('Real projection starts before the independent Game economic read completes',async()=>{
  let release:()=>void=()=>{},realStarted=false
  const ready=new Promise<void>(resolve=>{release=resolve})
  const f=fixture(true,{
    './fc27EconomicRead.server':{readFC27EconomicBatch:async()=>{await ready;return new Map()}},
    './playerService':{getPlayers:async()=>{realStarted=true;release();return{players:[]}}},
  })
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
    await Promise.race([f.service.getContextualSelectedPlayers(['a','b'],2,'pt','REAL'),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('SERIAL_CONTEXT_PROJECTIONS')),2000)})])
    assert(realStarted)
  }finally{release();clearTimeout(timer)}
})

test('Game retains its established asset/economic acquisition order without statistical fan-out',async()=>{
  let assetsRead=false
  const f=fixture(true,{
    './brandAssetReadService':{getBrandAssetsForEntities:async()=>{assetsRead=true;return{clubs:new Map(),leagues:new Map()}}},
    './fc27EconomicRead.server':{readFC27EconomicBatch:async()=>{assert(assetsRead);return new Map()}},
  })
  await f.service.getComparisonPlayers(['a','b'],'pt','GAME')
  assert(assetsRead);assert.equal(f.reads[0].select?.realLifeStats,undefined)
})

test("unknown slug is omitted without fabricating a player or filling missing attributes", async () => {
  const f = fixture()
  const result = await f.service.getSelectedPlayers(["missing", "a"], 2)
  assert.equal(result.length, 1)
  assert.equal(result[0].slug, "a")
  assert.equal(result[0].attributes, null)
  assert.equal(result[0].dynamicOverall, null)
  assert.equal(result[0].potential, null)
  assert.equal(result[0].marketValue, null)
  assert.equal(result[0].age, null)
  assert.equal(result[0].baseOverall, 80)
})

test("favorites lookup caps volume and deduplicates instead of querying each player", async () => {
  const f = fixture()
  await f.service.getSelectedPlayers(["a", "a", ...Array.from({ length: 100 }, (_, i) => "p-" + i)])
  assert.equal(f.reads.length, 1)
  assert.equal(f.reads[0].take, selections.FAVORITES_LIMIT)
})

test("selected cards receive existing nationality and alternate positions in the same bounded read", async () => {
  const f = fixture()
  const result = await f.service.getSelectedPlayers(["a", "b"])
  assert.equal(f.reads.length, 1)
  assert.equal(f.reads[0].select?.nationality, true)
  assert.equal(f.reads[0].select?.secondaryPositions, true)
  assert.deepEqual(JSON.parse(JSON.stringify(f.reads[0].select?.club)), {
    select: { id: true, name: true, slug: true, league: { select: { id: true, name: true, slug: true } } },
  })
  assert.equal(result[0].nationality, "Germany")
  assert.deepEqual(Array.from(result[0].secondaryPositions ?? []), ["MEI", "VOL"])
  assert.equal(result[1].nationality, null)
  assert.equal(result[1].clubAsset, null)
  assert.equal(result[1].leagueSlug, null)
})

test('Real statistics reuse the selected player query and Game never loads statistical relations',async()=>{
 let playerQueries=0,projections=0;const scopes:Prisma.PlayerFindManyArgs[]=[]
 const f=fixture(false,{
  '../lib/prisma':{prisma:{player:{findMany:async(args:Prisma.PlayerFindManyArgs)=>{playerQueries++;scopes.push(args);return[row('a'),row('b')].map(p=>({...p,realLifeStats:[{id:p.id,season:2026,apiTeamId:1,apiLeagueId:39,teamName:'Club',competitionName:'League',position:'Midfielder',appearances:2,minutes:180,goals:3,assists:null}]}))}}}},
  './playerService':{getPlayers:async()=>({players:[]})},
  './realStatisticsRead.server':{readPlayerRealStatistics:()=>{throw Error('DUPLICATE_PLAYER_QUERY')},projectPlayerRealStatistics:async(players:{id:string;realLifeStats:unknown[]}[])=>{projections++;assert.equal(players.length,2);return new Map(players.map(p=>[p.id,p.realLifeStats]))}}
 })
 const real=await f.service.getComparisonPlayers(['a','b'],'en','REAL');assert.equal(playerQueries,1);assert.equal(projections,1);assert(scopes[0].select?.realLifeStats);assert.equal(real[0].realStatistics?.[0].goals,3)
 await f.service.getComparisonPlayers(['a','b'],'en','GAME');assert.equal(playerQueries,2);assert.equal(projections,1);assert.equal(scopes[1].select?.realLifeStats,undefined)
})
