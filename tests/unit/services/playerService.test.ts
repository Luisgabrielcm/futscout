import assert from "node:assert/strict"
import { test } from "node:test"
import type { Prisma } from "../../../app/generated/prisma/client"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

function serviceFixture(row: mapper.DatabasePlayer | null = null, dependencies: Record<string, unknown> = {}) {
  const reads: Prisma.PlayerFindManyArgs[] = []
  const service = loadCatalogModule<typeof import("../../../services/playerService")>(
    "services/playerService.ts", {
      "server-only": {},
      "../lib/prisma": { prisma: { $queryRaw: async (query: { text: string }) => {
        assert.match(query.text, /SELECT DISTINCT s\."contentHash"/)
        assert.match(query.text, /s\.provider='FUTSCOUT_VALUE'/)
        return []
      }, player: {
        count: async () => 0,
        findMany: async (args: Prisma.PlayerFindManyArgs) => { reads.push(args); return [] },
        findFirst: async (args: Prisma.PlayerFindFirstArgs) => {
          assert.equal(args.where?.eaImportVisibility,'PUBLIC')
          return row
        },
      } } },
      "../mappers/mapDatabasePlayer": mapper,
      "../lib/playerCatalogParams": params,
      "../lib/playerCatalogOrder": order,
      "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
      ...dependencies,
    },
  )
  return { service, reads }
}

test("service independently rejects invalid numbers before constructing Prisma filters", async () => {
  const { service, reads } = serviceFixture()
  const result = await service.getPlayers({
    maxValue: 1.5, maxAge: Infinity, minPace: NaN, minOverall: -1, page: 1e100, pageSize: 1000,
  })
  assert.equal(result.page, 1)
  assert.equal(result.pageSize, 24)
  assert.equal(reads[0].skip, 0)
  assert.equal(reads[0].take, 24)
  assert.equal(reads[0].where?.marketValue, undefined)
  assert.equal(reads[0].where?.dateOfBirth, undefined)
  assert.equal(reads[0].where?.officialOverall, undefined)
})

test('FC IQ filtering verifies EA ID and birth in read-only projection before selecting the page', async () => {
  const f=serviceFixture(null,{
    './fcIqRead.server': {
      fcIqFilterIds:()=>['1','2'],
      readFcIq:(p:{externalId:string;dateOfBirth:Date})=>p.externalId==='1'&&p.dateOfBirth.toISOString().startsWith('2000-01-01')?{roles:[{code:106}],unresolved:[]}:undefined,
    },
    '../lib/prismaReadOnly':{withPrismaReadOnly:async(_db:unknown,read:(tx:unknown)=>Promise<unknown>)=>read({player:{findMany:async()=>[
      {externalId:'1',dateOfBirth:new Date('2000-01-01')},{externalId:'2',dateOfBirth:new Date('2001-01-01')},
    ]}})},
    '../app/generated/prisma/client':{Prisma: (await import('../../../app/generated/prisma/client')).Prisma},
  })
  await f.service.getPlayers({fcIq:106,search:'example',league:'fixture-league'})
  assert.deepEqual(JSON.parse(JSON.stringify(f.reads[0].where?.externalId)),{in:['1']})
  assert.match(JSON.stringify(f.reads[0].where),/example/)
  assert.match(JSON.stringify(f.reads[0].where),/fixture-league/)
})

test("value filters use economic current, preserving pagination and unrelated sort", async () => {
  const { service, reads } = serviceFixture()
  await service.getPlayers({ maxValue: 20_000_000, page: 3, pageSize: 24, sort: "pace-desc" })
  const serialized = JSON.stringify(reads[0].where)
  assert.match(serialized, /economicCurrents/)
  assert.match(serialized, /"lte":20000000/)
  assert.match(serialized, /"currency":"EUR"/)
  assert.equal(reads[0].where?.marketValue, undefined)
  assert.equal(reads[0].skip, 48)
  assert.equal(reads[0].take, 24)
  assert.deepEqual(reads[0].orderBy, order.getPlayerOrderBy("pace-desc"))
})

test("slug lookup distinguishes absent player from incomplete record", async () => {
  assert.equal(await serviceFixture().service.getPlayerBySlug("absent"), null)
  const result=await serviceFixture(catalogPlayer({ attributes: null })).service.getPlayerBySlug("fixture")
  assert.equal(result?.status,'incomplete')
  assert.equal(result?.id,'fixture-player')
  assert.equal(result?.name,'Jogador de teste')
  assert.equal(result?.eaAvailability,undefined)
})
