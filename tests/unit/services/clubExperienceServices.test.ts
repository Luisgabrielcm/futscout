import { nationalityMemberships } from "../../../lib/nationalityMembership"
import assert from "node:assert/strict"
import { test } from "node:test"
import { cache } from "react"
import * as directory from "../../../lib/directoryCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as clubIdentityAliases from "../../../services/clubIdentityAliases"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import type { Prisma } from "../../../app/generated/prisma/client"
import { catalogPlayer } from "../../fixtures/catalogPlayer"

for (const locale of ['pt', 'en'] as const) test(`${locale}: full Real squad cards preserve stored outfield and dedicated goalkeeper attributes`, async () => {
  const queries: Prisma.PlayerFindManyArgs[] = []
  const keeper = catalogPlayer({ id: 'keeper', externalId: null, position: 'GOL', attributes: null,
    goalkeeperAttributes: { diving: 81, handling: 79, kicking: 76, positioning: 82, reflexes: 84,
      provider: 'EA', observedAt: new Date('2026-12-01T00:00:00Z') } })
  const outfield = catalogPlayer({ id: 'outfield', externalId: null })
  const service = loadCatalogModule<typeof import('../../../services/playerService')>('services/playerService.ts', {
    'server-only': {}, '../lib/prisma': { prisma: { player: {
      findMany: async (args: Prisma.PlayerFindManyArgs) => {
        queries.push(args)
        return [keeper, outfield].map(row => ({ ...row,
          attributes: args.include?.attributes === false ? null : row.attributes,
          goalkeeperAttributes: args.include?.goalkeeperAttributes === false ? null : row.goalkeeperAttributes }))
      },
    } } }, '../lib/playerCatalogOrder': order, '../mappers/mapDatabasePlayer': mapper,
    './brandAssetReadService': { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const cards = await service.getClubRosterCards(['keeper', 'outfield', 'keeper'], 'REAL', locale)
  assert.equal(queries.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(queries[0].where)), { id: { in: ['keeper', 'outfield'] }, eaImportVisibility: 'PUBLIC' })
  assert.equal(cards.length, 2)
  assert.equal(cards[0].goalkeeperAttributes?.diving, 81)
  assert.equal(cards[0].attributes, null)
  assert.equal(cards[1].attributes?.pace.overall, outfield.attributes!.pace)
  assert.equal(queries[0].take, undefined)
  assert.equal(queries[0].skip, undefined)
})

test("overview shares one compact roster query with current potential, without pagination or attribute joins", async () => {
  const queries: Prisma.PlayerFindManyArgs[] = []
  const memberships: string[] = []
  const rows = [{ id: "p", secondaryPosition: "VOL", secondaryPositions: ["MC"], potential: null, marketValue: BigInt(0) }]
  const service = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "server-only": {}, react: { cache }, "../lib/prisma": { prisma: { $queryRaw: async (sql: TemplateStringsArray) => {
      memberships.push(sql.join("?"))
      return [{ id: "p", externalId: "42", clubId: "one-club", position: "MC", overall: 75 }]
    }, player: {
      findMany: async (args: Prisma.PlayerFindManyArgs) => { queries.push(args); return rows },
    } } }, "../lib/directoryCatalogParams": directory, "./playerService": {},
    "./clubIdentityAliases": clubIdentityAliases,
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getClubRoster("one-club")
  assert.equal(memberships.length, 1)
  assert.match(memberships[0], /JOIN "Club" c ON c.id=p\."clubId" AND c\."eaImportVisibility"='PUBLIC'/)
  assert.equal(queries.length, 1)
  assert.deepEqual(JSON.parse(JSON.stringify(queries[0].where)), { eaImportVisibility: "PUBLIC", id: { in: ["p"] } })
  assert.deepEqual(Object.keys(queries[0].select!).sort(), ["id", "externalId", "slug", "name", "imageUrl", "position", "officialOverall", "secondaryPosition", "secondaryPositions", "potential", "economicCurrents", "currentFutscoutPotential"].sort())
  assert.equal(queries[0].take, undefined)
  assert.equal(queries[0].skip, undefined)
  assert.equal(queries[0].include, undefined)
  assert.equal(result[0].potential, null)
  assert.equal(result[0].marketValue, null)
})

test("best clubs sorts across all matching club metadata BEFORE pagination, ties deterministic", async () => {
  const queries: Prisma.ClubFindManyArgs[] = []
  const memberships: string[] = []
  const clubs = Array.from({ length: 25 }, (_, i) => ({ id: String(i), name: `Club ${String(i).padStart(2, "0")}`, slug: String(i), imageUrl: null, league: { id: "league", name: "League", slug: "league" }, _count: { players: 1 } }))
  const prisma = { $queryRaw: async (sql: TemplateStringsArray) => {
    memberships.push(sql.join("?"))
    return clubs.map((club, i) => ({ id: `p-${i}`, externalId: String(i), clubId: club.id, position: "MC", overall: i }))
  }, club: {
    findUnique: async () => null,
    count: async () => 25,
    findMany: async (args: Prisma.ClubFindManyArgs) => { queries.push(args); return clubs },
  } }
  const service = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "server-only": {}, react: { cache }, "../lib/prisma": { prisma }, "../lib/directoryCatalogParams": directory, "./playerService": {},
    "./clubIdentityAliases": clubIdentityAliases,
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const result = await service.getClubs({ sort: "best", page: 2, league: "league" })
  assert.deepEqual(JSON.parse(JSON.stringify(result.clubs.map(c => c.id))), ["0"])
  assert.equal(queries[0].take, undefined)
  assert.equal(queries[0].select?.players, undefined)
  assert.equal(memberships.length, 1)
  assert.match(memberships[0], /WHERE p\."eaImportVisibility"='PUBLIC'/)
  assert.deepEqual(JSON.parse(JSON.stringify(queries[0].where?.id)), { in: clubs.map(c => c.id) })
  assert.equal(result.totalPages, 2)
})

test("country grouping normalizes exact aliases, skips null, scopes pages to eligible identities", async () => {
  const calls: unknown[] = []
  const service = loadCatalogModule<typeof import("../../../services/countryService")>("services/countryService.ts", {
    "server-only": {}, react: { cache }, "../lib/prisma": { prisma: {} },
    "../lib/prismaReadOnly": { withPrismaReadOnly: async (_db: unknown, read: (tx: unknown) => unknown) => read({ $queryRaw: async () => [
      { id: "one", nationality: "Spain" }, { id: "two", nationality: "Spain" }, { id: "three", nationality: "Espanha" }, { id: "four", nationality: null },
    ] }) },
    "../lib/futscoutPotential/catalog": { potentialPageSql: () => "ELIGIBLE_IDENTITIES" },
    "../lib/nationalityMembership": { nationalityMemberships },
    "../lib/selectedEaCatalog.server": { selectedEaPlayer: () => null },
    "../lib/nativeNationalityFlag": { nativeCongoFlag: () => undefined },
    "./nationalityEvidence.server": { readNationalityEvidence: () => [], provenAdditionalNationalities: () => [] },
    "./playerService": { getPlayers: async (...args: unknown[]) => { calls.push(args); return {} } },
  })
  const country = await service.getCountry("es")
  assert.equal(country?.total, 3)
  assert.equal(await service.getCountry("not-a-country"), null)
  await service.getCountryPlayers(country!.nationalities, { page: 2, sort: "potential-desc" }, "en")
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), [{ page: 2, sort: "potential-desc", membershipContext: "GAME", economicContext: "GAME" }, { playerIds: ["one", "three", "two"], publicSearch: true, locale: "en" }])
})

test("player filters compose secondary positions, search, nationality and PlayStyle+ in count AND list", async () => {
  const counts: Prisma.PlayerCountArgs[] = [], lists: Prisma.PlayerFindManyArgs[] = []
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": { prisma: { player: {
      count: async (args: Prisma.PlayerCountArgs) => { counts.push(args); return 0 },
      findMany: async (args: Prisma.PlayerFindManyArgs) => { lists.push(args); return [] },
    } } }, "../lib/playerCatalogOrder": order, "../mappers/mapDatabasePlayer": mapper,
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  await service.getPlayers({ search: "Target", position: "MC", playStyle: "tiki-taka", playStyleLevel: "plus", page: 2 }, { nationalities: ["Spain"] })
  const where = JSON.parse(JSON.stringify(lists[0].where))
  assert.deepEqual(where, JSON.parse(JSON.stringify(counts[0].where)))
  assert.equal(where.OR[0].name.contains, "Target")
  assert.deepEqual(where.AND, [
    { OR: [{ position: "MC" }, { secondaryPositions: { has: "MC" } }, { secondaryPosition: "MC" }] },
    { OR: [{ attributes: { isNot: null } }, { position: "GOL", goalkeeperAttributes: { isNot: null } }] },
  ])
  assert.deepEqual(where.nationality, { in: ["Spain"] })
  assert.deepEqual(where.playStyles, { some: { playStyle: { code: "tiki-taka" }, level: "plus" } })
  assert.equal(lists[0].take, 24)
  assert.equal(lists[0].skip, 24)
})
