import assert from "node:assert/strict"
import { test } from "node:test"
import { cache, createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import * as directory from "../../../lib/directoryCatalogParams"
import * as clubRating from "../../../lib/clubRating"
import * as restOfWorld from "../../../lib/restOfWorldGame"
import * as careerDirectory from "../../../lib/gameCareerClubDirectory"
import {gamePublicClubGroups} from '../../../lib/gamePublicClubDirectory'
import { eaLeagueDirectoryEvidence, eligibleEaDirectoryClubGroups } from "../../../lib/eaLeagueDirectory"
import * as clubIdentityAliases from "../../../services/clubIdentityAliases"
import { resolveAssetSource, type AssetReference } from "../../../lib/assetPipeline"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import type { Prisma } from "../../../app/generated/prisma/client"

const snapshot = { ...eaLeagueDirectoryEvidence }

test("the native group includes all 21 verified clubs and excludes special teams", () => {
  const ids = restOfWorld.restOfWorldClubIds(snapshot)
  assert(ids)
  assert.equal(new Set(ids).size, 21)
  for (const id of ["278", "280", "393", "1598"]) assert(ids.includes(id))
  for (const id of ["111596", "132727", "132728"]) assert(!ids.includes(id))
  assert.equal(restOfWorld.restOfWorldClubIds({ ...snapshot, version: "1203" }), null)
  assert.equal(restOfWorld.restOfWorldName("en"), "Rest of World")
  assert.equal(restOfWorld.restOfWorldName("pt"), "Resto do Mundo")
})

test("website reads the group by EA club ID, preserving rosters and excluding Vida Real", async () => {
  const queries: Prisma.ClubWhereInput[] = []
  const clubs = [
    { id: "olympiacos", name: "Olympiacos FC", slug: "olympiacos-fc" },
    { id: "paok", name: "PAOK", slug: "paok" },
  ].map((club, index) => ({ ...club, externalId: index === 0 ? "280" : "393",
    imageUrl: null, league: { id: "hellas", slug: "hellas", name: "Hellas Liga" } }))
  const service = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "server-only": {}, react: { cache },
    "../lib/prisma": { prisma: { club: {
      count: async (args: { where: Prisma.ClubWhereInput }) => { queries.push(args.where); return 2 },
      findMany: async (args: { where: Prisma.ClubWhereInput }) => { queries.push(args.where); return clubs },
    } } },
    "../lib/prismaReadOnly": { readCatalogueQuery: (read: () => unknown) => read() },
    "../lib/directoryCatalogParams": directory,
    "../lib/restOfWorldGame": restOfWorld,
    "../lib/gameCareerClubDirectory": careerDirectory,
    "../lib/clubRating": clubRating,
    "../lib/selectedEaCatalog.server": { selectedEaCatalog: () => snapshot },
    "./clubIdentityAliases": clubIdentityAliases,
    "./clubMembershipCatalog.server": { getVisibleGameClubMembership: async () => new Map([
      ["olympiacos", { playerIds: ["p1"], rating: clubRating.calculateClubRating([], 1) }],
    ]) },
    "./playerService": {},
    './searchEntities.server':{getSearchEntities:async()=>({clubs:[{id:'aek',name:'AEK Athens',aliases:['AEK Atenas']}],leagues:[]})},
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const input = { league: restOfWorld.REST_OF_WORLD_SLUG, membershipContext: "GAME" }
  const result = await service.getClubs({ ...input, search: "AEK Atenas" })
  const where = JSON.parse(JSON.stringify(queries[0]))
  assert.deepEqual(where, JSON.parse(JSON.stringify(queries[1])))
  assert.equal(where.eaImportVisibility, "PUBLIC")
  assert.deepEqual(where.externalId.in, restOfWorld.restOfWorldClubIds(snapshot))
  assert(where.AND.some((clause:{id:{in:string[]}})=>clause.id.in.includes('aek')))
  assert.equal(where.league, undefined)
  assert.equal(result.clubs[0]._count.players, 1)
  assert.equal(result.clubs[1]._count.players, 0)
  assert.equal(result.clubs[0].league.name, "Hellas Liga")
  assert.equal((await service.getClubs({ ...input, membershipContext: "REAL" })).total, 0)
  assert.equal(queries.length, 2)
  assert.equal(result.clubs[0].isRestOfWorld, true)
  const options = { careerDirectory: true }
  assert.equal((await service.getClubs({ membershipContext: "GAME", league: "1-liga-classic-switzerland-real" }, options)).total, 0)
  assert.equal(queries.length, 2)
  await service.getClubs({ membershipContext: "GAME", league: "efl-championship" }, options)
  const championship = JSON.parse(JSON.stringify(queries[2]))
  assert.equal(championship.externalId.in.length, 24)
  assert(championship.externalId.in.includes("19")) // West Ham's stored league is Premier League.
  assert(!championship.externalId.in.includes("2")) // Aston Villa stays in the native Premier League.
  assert.equal(championship.league, undefined)
})

test("Clubes includes every proven Game club group and keeps Real league options separate in both languages", async () => {
  const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/clubes/page")>(
    "app/[locale]/clubes/page.tsx", {
      "../../../services/clubService": { getClubs: async (input: {league?: string}) => input.league === restOfWorld.REST_OF_WORLD_SLUG
        ? { clubs: [{ id: "paok", isRestOfWorld: true }], total: 1 }
        : { clubs: [], total: 0 } },
      "../../../services/playerService": { getLeagues: async () => [{ id: "real", slug: "liga-futve", name: "Liga FUTVE" }] },
      '../../../services/clubCountryRead.server':{getPublicClubCountries:async()=>[{id:'eligible',country:null,league:{id:'real',slug:'liga-futve',name:'Liga FUTVE'}}]},
      '../../components/ClubDirectoryList':{__esModule:true,default:()=>null},
      "../../../lib/selectedEaCatalog.server": { selectedEaCatalog: () => snapshot },
      "../../../lib/restOfWorldGame": restOfWorld,
      "../../../lib/gameCareerClubDirectory": careerDirectory,
      "../../../lib/directoryCatalogParams": directory,
      "../../components/DirectoryCatalog": {
        DirectoryNav: ({ children }: { children: ReactNode }) => createElement("nav", null, children),
        DirectorySearch: ({ league, leagues }: { league?: string; leagues: { id: string; slug: string; name: string }[] }) =>
          createElement("select", { defaultValue: league }, leagues.map(({ id, slug, name }) =>
            createElement("option", { key: id, value: slug }, name))),
        DirectoryPagination: () => null,
        ClubCard: ({ club }: { club: { league: { asset?: AssetReference } } }) =>
          createElement("div", { "data-group-crest": resolveAssetSource(club.league.asset, "league") }),
      },
      "next/link": { default: ({ href, children }: { href: string; children: ReactNode }) =>
        createElement("a", { href }, children), __esModule: true },
    },
  )
  for (const locale of ["pt", "en"] as const) {
    const params = Promise.resolve({ locale })
    const game = renderToStaticMarkup(await Page({ params, searchParams: Promise.resolve({ league: "liga-futve" }) }))
    assert.equal([...game.matchAll(/<option /g)].length, gamePublicClubGroups(snapshot).length)
    assert(game.includes(restOfWorld.restOfWorldName(locale)))
    assert(game.includes("Premier League"))
    assert(game.includes('CONMEBOL Libertadores'));assert(game.includes('CONMEBOL Sudamericana'))
    assert(!game.includes("liga-futve"))
    assert(!game.includes("76-4477b0aff195.png"))
    const group = renderToStaticMarkup(await Page({ params, searchParams: Promise.resolve({ league: restOfWorld.REST_OF_WORLD_SLUG }) }))
    assert.match(group, /<header[^>]*>[\s\S]*?<img[^>]*76-4477b0aff195\.png/)
    assert.match(group, /data-group-crest="[^"]*76-4477b0aff195\.png/)
    const real = renderToStaticMarkup(await Page({ params, searchParams: Promise.resolve({ membershipContext: "REAL" }) }))
    assert(real.includes("Liga FUTVE"))
    assert(!real.includes(restOfWorld.REST_OF_WORLD_SLUG))
    assert(!real.includes("76-4477b0aff195.png"))
  }
})

test("the directory restores club-only categories with group destinations, not fake league pages", async () => {
  const leagues = loadCatalogModule<typeof import("../../../services/leagueService")>("services/leagueService.ts", {
    "server-only": {},
    "../lib/prisma": { prisma: { league: { findMany: async () => careerDirectory.gameCareerLeagues(snapshot).map(row => ({ ...row, country: "", _count: { clubs: row.clubEaIds.length } })) },
      club: { findMany: async () => [...new Set(eligibleEaDirectoryClubGroups(snapshot).flatMap(group => [...group.clubEaIds]))].map(externalId => ({ id: externalId, externalId })) } } },
    "../lib/directoryCatalogParams": directory,
    "../lib/selectedEaCatalog.server": { selectedEaCatalog: () => snapshot },
    "../lib/futscoutPotential/catalog": { readCatalogueQuery: (read: () => unknown) => read() },
    "../lib/nativeGameTournamentSlug": {},
    "./clubService": {},
    "./clubMembershipCatalog.server": {},
    "./playerService": {},
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ leagues: new Map() }) },
  })
  const [first, second] = await Promise.all([1, 2].map(page => leagues.getGameCareerLeagueCatalog({ page }, "pt")))
  const expected = careerDirectory.gameCareerLeagues(snapshot).length + eligibleEaDirectoryClubGroups(snapshot).length
  assert.equal(first.total, expected)
  const all = [...first.leagues, ...second.leagues]
  assert.equal(new Set(all.map(league => league.slug)).size, expected)
  assert.equal(all.find(league => league.slug === "brasileirao-serie-a")?._count.clubs, 14)
  const rest = all.find(league => league.slug === restOfWorld.REST_OF_WORLD_SLUG)
  assert.equal(rest?._count.clubs, 21)
  assert.equal((await leagues.getGameCareerLeagueCatalog({ search: "brasileirao" }, "pt")).total, 1)
  assert.equal((await leagues.getGameCareerLeagueCatalog({ search: "Carabao" }, "en")).total, 0)

  const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/ligas/page")>(
    "app/[locale]/ligas/page.tsx", {
      "../../../services/leagueService": { ...leagues, getLeagueCatalog: async () => ({ leagues: [], total: 0 }) },
      "../../../lib/directoryCatalogParams": directory,
      "../../components/DirectoryCatalog": {
        DirectoryNav: ({ children }: { children: ReactNode }) => createElement("nav", null, children),
        DirectorySearch: () => null,
        DirectoryPagination: () => null,
        LeagueCard: ({ href, league }: { href: string; league: { name: string } }) => createElement("a", { href }, league.name),
      },
    },
  )
  for (const locale of ["pt", "en"] as const) {
    const params = Promise.resolve({ locale })
    const game = renderToStaticMarkup(await Page({ params, searchParams: Promise.resolve({
      membershipContext: "GAME", search: restOfWorld.restOfWorldName(locale),
    }) }))
    // The page supplies an explicit group destination; it must never point to /ligas/resto-do-mundo.
    assert(game.includes(`/${locale}/clubes/grupos/resto-do-mundo?membershipContext=GAME`))
    assert(game.includes(restOfWorld.restOfWorldName(locale)))
    const real = renderToStaticMarkup(await Page({ params, searchParams: Promise.resolve({ membershipContext: "REAL" }) }))
    assert(!real.includes(restOfWorld.REST_OF_WORLD_SLUG))
  }
})
