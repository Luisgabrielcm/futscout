import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { createElement, type ReactNode, type ComponentType } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import * as directory from "../../../lib/directoryCatalogParams"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { formatCurrency } from "../../../utils/formatCurrency"
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"
import * as visualAssets from "../../../lib/visualAssets"
import * as clubMultiCompetition from "../../../lib/clubMultiCompetition"
import * as clubOverview from "../../../lib/clubOverview"
import { clubComponents } from "../../helpers/clubExperienceFixture"

const link = ({ children, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) => {
  const attributes = { ...props }
  delete attributes.prefetch
  return createElement("a", attributes, children)
}
const { default: Image } = loadCatalogModule<typeof import("../../../app/components/PlayerImage")>(
  "app/components/PlayerImage.tsx", { react: React, "../../lib/visualAssets": visualAssets },
)
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>(
  "app/components/PlayerCard.tsx", {
    "next/link": link, "./PlayerImage": Image, "../../utils/formatCurrency": { formatCurrency },
    "./PlayerActions": () => null,
  },
)
const components = loadCatalogModule<typeof import("../../../app/components/DirectoryCatalog")>(
  "app/components/DirectoryCatalog.tsx", {
    "next/link": link, "./PlayerImage": Image, "./PlayerCard": Card, "../../lib/directoryCatalogParams": directory,
  },
)
const clubSquad=loadCatalogModule<typeof import('../../../app/components/ClubSquad')>('app/components/ClubSquad.tsx',{'./ClubExperience':clubComponents})
const clubDirectoryList=loadCatalogModule<typeof import('../../../app/components/ClubDirectoryList')>('app/components/ClubDirectoryList.tsx',{})
const competitionStyles = { __esModule: true, default: {} }
const trophyComponents = loadCatalogModule("app/components/ClubTrophies.tsx", {
  "./ClubTrophies.module.css": competitionStyles,
})
const clubCompetition = loadCatalogModule("app/components/ClubRealCompetition.tsx", {
  "./ClubRealCompetition.module.css": competitionStyles,
})
const multiCompetition = loadCatalogModule("app/components/ClubMultiCompetition.tsx", {
  "./ClubRealCompetition.module.css": competitionStyles,
  "./ClubRealCompetition": clubCompetition,
  "../../lib/clubMultiCompetition": clubMultiCompetition,
})
const overviewComponents=loadCatalogModule('app/components/ClubOverviewPanels.tsx',{
  '../../lib/clubOverview':clubOverview,'./ClubMultiCompetition':multiCompetition,
  './ClubOverviewPanels.module.css':competitionStyles,
})

const club = { id: "club", name: "Clube Teste", slug: "clube-teste", imageUrl: null,
  league: { name: "Liga Teste", slug: "liga-teste" }, _count: { players: 1 } }
const league = { id: "league", name: "Liga Teste", slug: "liga-teste", country: "Não informado", _count: { clubs: 1 } }
const pagination = { page: 1, total: 0, totalPages: 1, pageSize: 24 }

for (const locale of ['pt','en'] as const) for (const total of [0,1,2]) {
  test(`${locale}: club result count uses singular only for one, before/independent of pagination`,async()=>{
    const f=pageFixture('clubes');f.clubs.total=total
    const html=renderToStaticMarkup(await f.page.default({...f.props(),params:Promise.resolve({slug:'fixture',locale})}))
    const expected=locale==='pt' ? `${total} ${total===1?'clube encontrado':'clubes encontrados'}` : `${total} ${total===1?'club found':'clubs found'}`
    assert(html.includes(`<p class="playersResultsSummary">${expected}</p>`))
  })
}

test("directory and pagination destinations load on navigation in both locales and contexts", () => {
  for (const locale of ["pt", "en"] as const) for (const context of ["GAME", "REAL"] as const) {
    const links: { href: string; prefetch?: boolean }[] = []
    const onDemandLink = ({ children, prefetch, ...props }: { href: string; children: ReactNode; prefetch?: boolean }) => {
      links.push({ href: props.href, prefetch })
      return createElement("a", props, children)
    }
    const directoryComponents = loadCatalogModule<typeof import("../../../app/components/DirectoryCatalog")>(
      "app/components/DirectoryCatalog.tsx", {
        "next/link": onDemandLink, "./PlayerCard": () => null, "./ClubBadge": () => null, "./LeagueLogo": () => null,
        "../../lib/directoryCatalogParams": directory,
      },
    )
    const { default: Pagination } = loadCatalogModule<typeof import("../../../app/components/CatalogPagination")>(
      "app/components/CatalogPagination.tsx", { "next/link": onDemandLink },
    )
    const pageHref = (page: number) => `/${locale}/clubes?membershipContext=${context}&page=${page}`
    renderToStaticMarkup(createElement(React.Fragment, null,
      createElement(directoryComponents.DirectoryNav as ComponentType<{ locale: "pt" | "en" }>, { locale }),
      createElement(directoryComponents.DirectorySearch, { locale, action: `/${locale}/clubes`, membershipContext: context }),
      createElement(directoryComponents.ClubCard, { locale, club, membershipContext: context }),
      createElement(directoryComponents.LeagueCard, { locale, league, membershipContext: context }),
      createElement(Pagination, { locale, page: 2, totalPages: 3, href: pageHref, label: "pages" }),
      createElement(Pagination, { locale, page: 4, totalPages: 3, href: pageHref, label: "pages" }),
    ))
    assert.equal(links.length, 6) // Home belongs to the shared layout, not each directory.
    assert(links.every(link => link.prefetch === false))
    assert(links.some(link => link.href === `/${locale}/clubes/clube-teste?membershipContext=${context}`))
    assert(links.some(link => link.href === `/${locale}/ligas/liga-teste?membershipContext=${context}`))
    assert(links.some(link => link.href === pageHref(1)))
    assert(links.some(link => link.href === pageHref(3)))
  }
})
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<CatalogSearchParams> }
type PageModule = {
  default: (props: Props) => Promise<ReactNode>
  generateMetadata: (props: Pick<Props, "params">) => Promise<{ title: string }>
}

function pageFixture(kind: "clubes" | "ligas", detail = false, missing = false, filled = false, realPrimary: {providerTeamId:number;league:{id:string;name:string;slug:string};hasCatalogLeague:boolean}|null=null) {
  const signal = new Error("NOT_FOUND")
  const calls: { name: string; input: unknown }[] = []
  const record = (name: string, input: unknown) => { calls.push({ name, input }) }
  const clubs = { ...pagination, clubs: filled ? [club] : [] }
  const leagues = { ...pagination, leagues: filled ? [league] : [] }
  const players = { ...pagination, players: filled ? [mapDatabasePlayer(catalogPlayer())] : [] }
  const clubService = {
    getClubOverviewRoster: async () => { record("overview", {}); return filled ? [{ ...catalogPlayer(), imageUrl: null }] : [] },
    getClubRoster:async()=>{record('nativeRoster',{});return []},
    getClubRatings: async () => new Map([[club.id, { overall: null, goalkeeper: null, rated: 0, total: 1 }]]),
    getClubBySlug: async () => missing ? null : club,
    getClubs: async (input: unknown) => { record("clubs", input); return clubs },
    getClubPlayers: async (_id: string, input: unknown) => { record("clubPlayers", input); return players },
  }
  const leagueService = {
    getLeagueBySlug: async () => missing ? null : league,
    getLeagueCatalog: async (input: unknown) => { record("leagues", input); return leagues },
    getGameCareerLeagueCatalog: async (input: unknown) => { record("leagues", input); return leagues },
    getLeagueClubs: async (_slug: string, input: unknown) => { record("leagueClubs", input); return clubs },
    getLeaguePlayers: async (_slug: string, input: unknown) => { record("leaguePlayers", input); return players },
  }
  const prefix = detail ? "../../../../" : "../../../"
  const page = loadCatalogModule<PageModule>(`app/[locale]/${kind}/${detail ? "[slug]/" : ""}page.tsx`, {
    "next/link": link, "next/navigation": { notFound: () => { throw signal } },
    [prefix + "lib/directoryCatalogParams"]: directory,
    [prefix + "services/clubService"]: clubService,
    [prefix + "services/officialLineupService"]: { getLatestOfficialClubLineup: async () => null },
    [prefix + "services/clubCountryRead.server"]: {getClubProfileFacts:async()=>({founded:null,stadium:null}),getPublicClubCountries:async()=>[{id:club.id,country:null,league}], getClubCountry: async () => { record("country", {}); return { country: null, reason: "COUNTRY_EVIDENCE_ABSENT", proofs: [] } } },
    [prefix + "services/clubTrophyRead.server"]: { getClubTrophies: async () => { record("trophies", {}); return {records:[],reviewedEditions:0} } },
    [prefix + "services/clubRealSeasonRead.server"]: { getClubRealCompetitions: async () => {
      record("competitions", {})
      return { primary: realPrimary, competitions: [] }
    } },
    [prefix + "services/leagueService"]: leagueService,
    [prefix + "services/playerService"]: { getLeagues: async () => [league], getPlayers: async (input: unknown) => { record("squad", input); return players } },
    "../../../components/ClubExperience": clubComponents,
    '../../../components/ClubSquad':clubSquad,
    '../../components/ClubDirectoryList':clubDirectoryList,
    "../../../components/ClubTrophies": trophyComponents,
    "../../../components/ClubMultiCompetition": multiCompetition,
    '../../../components/ClubOverviewPanels':overviewComponents,
    '../../../components/ClubOverviewPage.module.css':competitionStyles,
    [detail ? "../../../components/DirectoryCatalog" : "../../components/DirectoryCatalog"]: components,
  })
  const props = (search: CatalogSearchParams = {}): Props => ({ params: Promise.resolve({ slug: "fixture" }), searchParams: Promise.resolve(search) })
  return { page, props, signal, calls, clubs, players }
}

test('overview keeps Game league identity separate from Real competition summaries and uses the verified league in Real',async()=>{
  const realPrimary={providerTeamId:1,league:{id:'real-league',name:'Verified Real league',slug:'verified-real'},hasCatalogLeague:false}
  const f=pageFixture('clubes',true,false,false,realPrimary)
  const game=renderToStaticMarkup(await f.page.default(f.props({membershipContext:'GAME'})))
  assert.match(game,/Liga Teste/);assert.doesNotMatch(game,/Verified Real league/)
  const real=renderToStaticMarkup(await f.page.default(f.props({membershipContext:'REAL'})))
  assert.match(real,/Verified Real league/)
  assert.doesNotMatch(real,/href="[^\"]*ligas\/verified-real/)
})

for (const kind of ["clubes", "ligas"] as const) {
  test(`${kind}: missing slug stops before roster queries and has honest missing metadata`, async () => {
    const f = pageFixture(kind, true, true)
    await assert.rejects(f.page.default(f.props()), (error) => error === f.signal)
    const metadata = await f.page.generateMetadata(f.props())
    assert.equal(metadata.title, kind === "clubes" ? "Clube não encontrado" : "Liga não encontrada")
    assert.equal(f.calls.length, 0)
  })

  test(`${kind}: list renders empty state, GET search and safe invalid navigation`, async () => {
    const f = pageFixture(kind)
    const html = renderToStaticMarkup(await f.page.default(f.props({ page: "NaN", search: [" Teste ", "ignore"] })))
    assert.match(html, kind === "clubes" ? /Nenhum clube encontrado/ : /Nenhuma liga encontrada/)
    assert.match(html, /method="get"/)
    assert.match(html, /value="Teste"/)
    assert.equal((f.calls[0].input as { page: number }).page, 1)
    assert.doesNotMatch(html, /href="\/pt"/) // No duplicate local Home control.
    assert.ok(html.includes(`href="/pt/${kind}?membershipContext=GAME"`))
    assert.doesNotMatch(html, /href="#"/)
  })

  test(`${kind}: detail empty roster and metadata use only actual entity fields`, async () => {
    const f = pageFixture(kind, true)
    const html = renderToStaticMarkup(await f.page.default(f.props()))
    assert.match(html, kind === "clubes" ? /XI completo indisponível/ : /Nenhum jogador com atributos disponíveis/)
    if(kind==='clubes')assert.match(renderToStaticMarkup(await f.page.default(f.props({tab:'squad'}))),/Nenhum jogador encontrado/)
    if (kind === "ligas") assert.match(html, /Nenhum clube encontrado/)
    assert.doesNotMatch(html, /apiFootballId|sourceHash|snapshotId/)
    if(kind==='clubes'){
      assert.match(html, /<dt>Estádio<\/dt><dd>Não informado<\/dd>/)
      assert.match(html, /<dt>Fundação<\/dt><dd>Não informado<\/dd>/)
      assert.match(html, /Títulos ainda não comprovados/)
    }else assert.doesNotMatch(html, /Não informado|Estádio|Títulos/)
    const metadata = await f.page.generateMetadata(f.props())
    assert.equal(metadata.title, kind === "clubes"
      ? "Clube Teste — jogadores e elenco" : "Liga Teste — clubes e jogadores")
  })

  test(`${kind}: lists and profiles expose real entity and player links`, async () => {
    const list = pageFixture(kind, false, false, true)
    const html = renderToStaticMarkup(await list.page.default(list.props()))
    assert.match(html, kind === "clubes" ? /href="\/pt\/clubes\/clube-teste\?membershipContext=GAME"/ : /href="\/pt\/ligas\/liga-teste\?membershipContext=GAME"/)
    const f = pageFixture(kind, true, false, true)
    const detail = renderToStaticMarkup(await f.page.default(f.props(kind==='clubes'?{tab:'squad'}:{})))
    assert.match(detail, kind === "clubes" ? /href="\/pt\/jogadores\/fixture-player\?catalog=currentClub%3Dclub"/ : /href="\/pt\/jogadores\/fixture-player\?catalog=league%3Dliga-teste"/)
    assert.match(detail, kind === "clubes" ? /href="\/pt\/ligas\/liga-teste"/ : /href="\/pt\/clubes\/clube-teste"/)
  })
}

test("league's two paginations preserve each other and provide independent page recovery", async () => {
  const f = pageFixture("ligas", true)
  Object.assign(f.clubs, { page: 2, totalPages: 3 })
  Object.assign(f.players, { page: 3, totalPages: 5 })
  const html = renderToStaticMarkup(await f.page.default(f.props({ page: "3", clubsPage: "2" })))
  assert.match(html, /href="\/pt\/ligas\/liga-teste\?page=3&amp;clubsPage=3#clubes"/)
  assert.match(html, /href="\/pt\/ligas\/liga-teste\?page=4&amp;clubsPage=2#jogadores"/)
  Object.assign(f.clubs, { page: 999 })
  const recovery = renderToStaticMarkup(await f.page.default(f.props({ page: "3", clubsPage: "999" })))
  assert.match(recovery, /href="\/pt\/ligas\/liga-teste\?page=3#clubes"/)
})

test("club fixtures read only competition data, and invalid tabs fall back safely", async () => {
  const f = pageFixture("clubes", true)
  const html = renderToStaticMarkup(await f.page.default(f.props({ tab: "fixtures" })))
  assert.match(html, /Classificação e calendário Real ainda não publicados para esta edição/)
  assert.deepEqual(f.calls.map(call => call.name), ["country","competitions"])
  await f.page.default(f.props({ tab: "invalid" }))
  assert.deepEqual(f.calls.map(call => call.name), ["country","competitions", "overview", "country",'nativeRoster', 'competitions', 'trophies'])
})

test("club squad preserves sorting/search/page and avoids unopened overview queries", async () => {
  const f = pageFixture("clubes", true, false, true)
  Object.assign(f.players, { page: 2, totalPages: 3 })
  const html = renderToStaticMarkup(await f.page.default(f.props({ tab: "squad", sort: "potential-desc", search: "Player", page: "2" })))
  assert.equal(f.calls.length, 3)
  assert.deepEqual(f.calls.map(call=>call.name),['clubPlayers','country','nativeRoster'])
  assert.equal(f.calls[0].name, "clubPlayers")
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0].input)), { search: "Player", page: 2, sort: "potential-desc" })
  assert.match(html, /tab=squad&amp;search=Player&amp;page=3&amp;sort=potential-desc/)
})

test("league sorting persists in BOTH independent paginations", async () => {
  const f = pageFixture("ligas", true)
  Object.assign(f.clubs, { page: 2, totalPages: 3 })
  Object.assign(f.players, { page: 3, totalPages: 5 })
  const html = renderToStaticMarkup(await f.page.default(f.props({ page: "3", clubsPage: "2", sort: "best" })))
  assert.match(html, /page=3&amp;sort=best&amp;clubsPage=3#clubes/)
  assert.match(html, /page=4&amp;sort=best&amp;clubsPage=2#jogadores/)
})

test("league detail sanitizes both page parameters without applying list search to rosters", async () => {
  const f = pageFixture("ligas", true)
  await f.page.default(f.props({ page: "-1", clubsPage: "Infinity", search: "ignored" }))
  assert.deepEqual(f.calls.map(({ input }) => (input as { page: number }).page), [1, 1])
})

test("directory cards use neutral brand fallbacks without inventing artwork", () => {
  const clubHtml = renderToStaticMarkup(createElement(components.ClubCard, { club }))
  const leagueHtml = renderToStaticMarkup(createElement(components.LeagueCard, { league }))
  assert.match(clubHtml, /brandAssetFallback-club/)
  assert.doesNotMatch(clubHtml, />F<\/span>/)
  assert.match(leagueHtml, /<h3><a[^>]+href="\/pt\/ligas\/liga-teste"><span class="competitionName">Liga Teste<\/span><\/a><\/h3>/)
  assert.doesNotMatch(leagueHtml, /<img|directoryBadgeFallback|Não informado/)
  assert.match(leagueHtml, /brandAssetFallback-league/)
})

test("directory badge falls back after an image load error without retrying/proxying", () => {
  type ImageProps = Parameters<typeof Image>[0]
  let failed: string | null = null
  const { default: TestImage } = loadCatalogModule<{ default: ComponentType<ImageProps> }>(
    "app/components/PlayerImage.tsx", {
      react: { useState: () => [failed, (value: string | null) => { failed = value }] },
      "../../lib/visualAssets": visualAssets,
    },
  )
  const component = TestImage as (props: ImageProps) => React.ReactElement<{ onError: () => void }>
  const props = { src: "/fixture-badge.png", alt: "Clube Teste", fallbackClassName: "directoryBadgeFallback" }
  const image = component(props)
  assert.equal(image.type, "img")
  image.props.onError()
  const html = renderToStaticMarkup(component(props))
  assert.match(html, /directoryBadgeFallback[^>]*>C<\/span>/)
  assert.doesNotMatch(html, /<img/)
})
