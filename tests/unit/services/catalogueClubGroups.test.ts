import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import * as directory from "../../../lib/directoryCatalogParams"
import * as rating from "../../../lib/clubRating"
import { eaLeagueDirectoryEvidence, eligibleEaDirectoryClubGroups, directoryClubGroupText } from "../../../lib/eaLeagueDirectory"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

const snapshot = { ...eaLeagueDirectoryEvidence }
const groups = eligibleEaDirectoryClubGroups(snapshot)
const member = (ids: string[]) => ({ playerIds: ids, rating: rating.calculateClubRating([], ids.length) })
const rows = [
  { id: "olympiacos", externalId: "280", name: "Olympiacos FC", slug: "olympiacos", imageUrl: null,
    league: { id: "hellas", name: "Hellas Liga", slug: "hellas" } },
  { id: "bahia", externalId: "1598", name: "Bahia", slug: "bahia-1598", imageUrl: null,
    league: { id: "brazil", name: "Brasileirão Série A", slug: "brasileirao-serie-a" } },
  { id: "same-name", externalId: "999999", name: "Olympiacos FC", slug: "unproved", imageUrl: null,
    league: { id: "unproved", name: "Other", slug: "other" } },
]

function fixture() {
  type Query = { where: { externalId: { in: string[] }; eaImportVisibility: string; AND?:{id:{in:string[]}}[];OR?: { name?: { contains: string } }[] }; take?: number; skip?: number }
  const queries: Query[] = [], contexts: string[] = []
  const eligible = (q: Query) => rows.filter(row => q.where.eaImportVisibility === "PUBLIC" && q.where.externalId.in.includes(row.externalId) && (!q.where.AND||q.where.AND.every(clause=>clause.id.in.includes(row.id)))
    && (!q.where.OR || q.where.OR.some(p => p.name && row.name.toLowerCase().includes(p.name.contains.toLowerCase()))))
  const service = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "server-only": {},
    "../lib/directoryCatalogParams": directory,
    "../lib/prisma": { prisma: { club: {
      count: async (q: Query) => { queries.push(q); return eligible(q).length },
      findMany: async (q: Query) => { queries.push(q); return eligible(q).slice(q.skip ?? 0, q.take === undefined ? undefined : (q.skip ?? 0) + q.take) },
    } } },
    "../lib/selectedEaCatalog.server": { selectedEaCatalog: () => snapshot },
    "./playerService": {},
    './searchEntities.server':{getSearchEntities:async()=>({clubs:rows,leagues:[]})},
    "./clubMembershipCatalog.server": {
      getClubMembershipIndex: async (context: string) => { contexts.push(context); return new Map(rows.map(row => [row.id, member(["real-1", "real-2"])])) },
      getVisibleGameClubMembership: async () => new Map(rows.map(row => [row.id, member(["game-1"])])),
    },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
    "./clubIdentityAliases": {},
    "../lib/fc27ClubGameData": {fc27ClubGameData: (id:string) => ({stars:id==='280'?5:1,budgetEur:null})},
  })
  return { service, queries, contexts }
}

test("catalog groups filter by reviewed EA IDs before counts and pages in both contexts", async () => {
  for (const context of ["GAME", "REAL"] as const) for (const group of groups) {
    const f = fixture(), result = await f.service.getClubs({ membershipContext: context }, { catalogGroup: group.slug })
    assert.equal(result.total, group.kind === "REST_OF_WORLD" ? 2 : 1)
    assert(!result.clubs.some(club => club.id === "same-name"))
    assert.deepEqual(f.queries[0].where, f.queries[1].where)
    assert.deepEqual([...f.queries[0].where.externalId.in], [...group.clubEaIds])
    assert.equal(f.queries[0].where.eaImportVisibility, "PUBLIC")
    const empty = await f.service.getClubs({ membershipContext: context, page: 2 }, { catalogGroup: group.slug })
    assert.equal(empty.clubs.length, 0); assert.equal(empty.total, result.total)
    const search = await f.service.getClubs({ membershipContext: context, search: "Bahia" }, { catalogGroup: group.slug })
    assert.equal(search.total, 1)
  }
})

test("Real navigation does not replace a club's league or read Game rosters", async () => {
  const f = fixture(), result = await f.service.getClubs({ membershipContext: "REAL" }, { catalogGroup: "resto-do-mundo" })
  const greek = result.clubs.find(club => club.id === "olympiacos")!
  assert.equal(greek.league.id, "hellas"); assert.equal(greek.league.name, "Hellas Liga")
  assert.equal(greek._count.players, 2); assert(f.contexts.every(context => context === "REAL"))
  const game = await f.service.getClubs({ membershipContext: "GAME" }, { catalogGroup: "resto-do-mundo" })
  assert.equal(game.clubs.find(club => club.id === "olympiacos")?._count.players, 1)
  assert.equal(game.clubs.find(club => club.id === "olympiacos")?.league.id, "hellas")
})

test("unknown groups never fall back to the unfiltered club directory", async () => {
  const f = fixture(), result = await f.service.getClubs({ membershipContext: "REAL" }, { catalogGroup: "unverified" })
  assert.equal(result.total, 0); assert.equal(f.queries.length, 0)
})

test("group best order follows the official Game stars shown by its shared cards, before pagination",async()=>{
  for(const membershipContext of ['GAME','REAL'] as const){
    const f=fixture(),result=await f.service.getClubs({membershipContext,sort:'best'},{catalogGroup:'resto-do-mundo'})
    assert.deepEqual(result.clubs.map(club=>club.id),['olympiacos','bahia'])
    assert.equal(f.queries[1].take,undefined)
  }
})

const link = ({ children, prefetch: _prefetch, ...props }: { href: string; prefetch?: boolean; children: ReactNode }) => {
  void _prefetch; return createElement("a", props, children)
}
const components = loadCatalogModule<typeof import("../../../app/components/DirectoryCatalog")>("app/components/DirectoryCatalog.tsx", {
  "next/link": link, "./PlayerCard": () => null, "./ClubBadge": () => null, "./LeagueLogo": () => null,
  "../../lib/directoryCatalogParams": directory,
})

test("group destinations preserve PT/EN, context, search, sort and each club's actual league", async () => {
  for (const locale of ["pt", "en"] as const) for (const context of ["GAME", "REAL"] as const) for (const group of groups) {
    const text = directoryClubGroupText(group, locale), calls: unknown[] = []
    const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/clubes/grupos/[slug]/page")>("app/[locale]/clubes/grupos/[slug]/page.tsx", {
      "next/link": link, "next/navigation": { notFound: () => { throw Error("NOT_FOUND") } },
      "../../../../../services/leagueService": { getCatalogueClubGroup: async () => ({ ...group, ...text, asset: null }) },
      "../../../../../lib/directoryCatalogParams": directory,
      "../../../../../services/clubService": { getClubs: async (input: unknown, options: unknown) => { calls.push({ input, options });
        return { clubs: [{ ...rows[0], _count: { players: 2 }, asset: null }], ...directory.directoryPagination(50, 2) } } },
      "../../../../components/DirectoryCatalog": components, "../../../../components/LeagueLogo": () => null,
    })
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale, slug: group.slug }),
      searchParams: Promise.resolve({ membershipContext: context, search: "Test", sort: "name-desc", page: "2" }) }))
    assert(html.includes(`/${locale}/clubes/grupos/${group.slug}`))
    assert(html.includes(`membershipContext=${context}&amp;search=Test&amp;page=3&amp;sort=name-desc`))
    assert(html.includes(`/${locale}/clubes/olympiacos?membershipContext=${context}`))
    assert(html.includes("Hellas Liga")); assert(html.includes(text.notice))
    assert(html.includes('name="sort"')); assert(!html.includes('name="league"'))
    assert.deepEqual(JSON.parse(JSON.stringify((calls[0] as { options: unknown }).options)), { catalogGroup: group.slug })
  }
})

test("both directory contexts link groups to their navigation route, with explicit group labels", async () => {
  for (const locale of ["pt", "en"] as const) for (const context of ["GAME", "REAL"] as const) {
    const result = { leagues: groups.map(group => ({ id: group.id, slug: group.slug, catalogGroup: group.slug,
      name: directoryClubGroupText(group, locale).name, categoryLabel: directoryClubGroupText(group, locale).label,
      country: "", asset: null, _count: { clubs: group.clubEaIds.length } })), ...directory.directoryPagination(groups.length, 1) }
    const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/ligas/page")>("app/[locale]/ligas/page.tsx", {
      "../../../services/leagueService": { getGameCareerLeagueCatalog: async () => result, getLeagueCatalog: async () => result },
      "../../../lib/directoryCatalogParams": directory,
      "../../components/DirectoryCatalog": components,
    })
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ membershipContext: context }) }))
    for (const group of groups) {
      assert(html.includes(`/${locale}/clubes/grupos/${group.slug}?membershipContext=${context}`))
      assert(!html.includes(`/${locale}/ligas/${group.slug}?`))
    }
    assert(html.includes(locale === "pt" ? "Agrupamento de clubes" : "EA FC catalog club group"))
  }
})
