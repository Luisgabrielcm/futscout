import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement, Suspense, type ReactNode } from "react"
import { getSiteUrl } from "../../../lib/siteUrl"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import * as homeI18n from '../../../lib/i18n/home'

test("public origin accepts HTTPS and local smoke, never credential-bearing or ambiguous URLs", () => {
  assert.equal(getSiteUrl("https://beta.example.org/"), "https://beta.example.org")
  assert.equal(getSiteUrl("http://localhost:3100"), "http://localhost:3100")
  for (const value of ["http://example.org", "https://user:private@example.org", "https://example.org/path", "https://example.org?secret=value", "https://example.org/#fragment", "not-a-url"]) {
    assert.throws(() => getSiteUrl(value), (error: unknown) => error instanceof Error &&
      error.message.startsWith("SITE_URL") && !error.message.includes(value))
  }
})

test("sitemap contains only the localized indexable entry routes and uses the configured origin", () => {
  const { default: sitemap } = loadCatalogModule<typeof import("../../../app/sitemap")>("app/sitemap.ts", {
    "../lib/siteUrl": { getSiteUrl: () => "https://beta.example.org" },
  })
  assert.deepEqual(Array.from(sitemap(), (entry) => entry.url),
    ["pt", "en"].flatMap((locale) => ["", "/jogadores", "/clubes", "/ligas"].map((path) => `https://beta.example.org/${locale}${path}`)))
})

test("robots permits public crawling and points to the minimal sitemap", () => {
  const { default: robots } = loadCatalogModule<typeof import("../../../app/robots")>("app/robots.ts", {
    "../lib/siteUrl": { getSiteUrl: () => "https://beta.example.org" },
  })
  const result = robots()
  assert.equal(result.sitemap, "https://beta.example.org/sitemap.xml")
  assert.equal(JSON.stringify(result.rules), JSON.stringify({ userAgent: "*", allow: "/" }))
})

test("Home waits for a request before any catalog read", async () => {
  const events: string[] = []
  let linkedCards=0
  let linkedLists=0
  const {default:CatalogPlayerCards}=loadCatalogModule<typeof import('../../../app/components/CatalogPlayerCards')>('app/components/CatalogPlayerCards.tsx',{'server-only':{},'./PlayerCard':()=>null})
  const {default:PlayerCollection}=loadCatalogModule<typeof import('../../../app/components/PlayerCollection')>('app/components/PlayerCollection.tsx',{'server-only':{},'./CatalogPlayerCards':CatalogPlayerCards})
  const { default: Home } = loadCatalogModule<typeof import("../../../app/[locale]/page")>("app/[locale]/page.tsx", {
    "next/server": { connection: async () => { events.push("request") } },
    "next/link": ({ children }: { children: ReactNode }) => createElement("span", null, children),
    react:{Suspense},'../../lib/i18n/home':homeI18n,
    "../../services/homeDiscovery.server": { getHomeDiscovery: async () => { events.push("database"); return {featured:[{id:'native-player',slug:'native-player',name:'Native Player',club:{name:'Native Club',slug:'native-club'}}],rankings:{overall:[],potential:[],market:[]},clubs:[],leagues:[],challenges:[]} } },
    "../components/HomeSearch": () => null, "../components/CatalogPlayerCards": CatalogPlayerCards,
    "../components/PlayerCollection": PlayerCollection,
    '../components/ClubBadge':()=>null,'../components/LeagueLogo':()=>null,'../components/HomeRankings':()=>null,
    '../components/HomeDiscovery.module.css':{},
  })
  assert.deepEqual(events, [])
  const home = await Home({})
  // React executes the async child below Suspense separately from Home.
  assert.deepEqual(events, ["request"])
  const visit = async (node: ReactNode): Promise<void> => {
    if (!node || typeof node !== "object" || !("type" in node)) return
    const element = node as React.ReactElement<{ children?: ReactNode; catalogContext?:string;clubSlug?:string;cards?:ReactNode;
      list?:React.ReactElement<{catalogContext:string;players:{club?:{slug?:string}}[]}> }>
    if (typeof element.type === "function" && ['HomeDiscoveryContent','PlayerCollection','CatalogPlayerCards'].includes(element.type.name)) {
      await visit(await (element.type as (props: unknown) => Promise<ReactNode>)(element.props))
      return
    }
    if (typeof element.type === "function" && element.type.name === 'CatalogViews') {
      assert(element.props.list)
      assert.equal(element.props.list.props.catalogContext,'membershipContext=GAME')
      assert.equal(element.props.list.props.players[0].club?.slug,'native-club')
      linkedLists++
      await visit(element.props.cards)
      return
    }
    if(element.props.catalogContext){assert.equal(element.props.clubSlug,'native-club');assert.equal(element.props.catalogContext,'membershipContext=GAME');linkedCards++}
    if(element.props.cards)await visit(element.props.cards)
    for (const child of [element.props.children].flat(Infinity) as ReactNode[]) await visit(child)
  }
  await visit(home)
  assert.deepEqual(events, ["request", "database"])
  assert.equal(linkedCards,1,'The shared card must retain its independent club navigation')
  assert.equal(linkedLists,1,'The shared list must receive the same contextual club without an additional read')
})

test("global metadata and language are honest and fonts require no external module", async () => {
  const layout = loadCatalogModule<typeof import("../../../app/[locale]/layout")>("app/[locale]/layout.tsx", {
    react: { Suspense }, "../components/GrowthMeasurement": () => null,
    "next/root-params": { locale: async () => "pt" },
    "../globals.css": {}, "next/server": { connection: async () => {} }, "next/navigation": { redirect: () => { throw new Error("unexpected redirect") } }, "../components/SiteNav": () => null,
  })
  const props = { children: null, params: Promise.resolve({ locale: "pt" }) }
  const metadata = await layout.generateMetadata(props)
  assert.equal(JSON.stringify(metadata.title), JSON.stringify({ default: "FutScout — Career Mode", template: "%s | FutScout" }))
  assert.equal((await layout.default(props)).props.lang, "pt-BR")
  assert.equal(metadata.description, "Explore jogadores, clubes e ligas para planejar seu Modo Carreira.")
})
