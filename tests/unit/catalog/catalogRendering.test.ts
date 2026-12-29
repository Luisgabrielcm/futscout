import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { createElement, type ComponentType, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { mapDatabasePlayerProfile, type PlayerProfile } from "../../../mappers/mapDatabasePlayer"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import {homeDiscoveryFixture} from '../../helpers/homeDiscoveryFixture'
import { renderSettledMarkup } from "../../helpers/renderSettledMarkup"
import { formatCurrency } from "../../../utils/formatCurrency"
import { getOverallDifference } from "../../../utils/getOverallDifference"
import * as catalogParams from "../../../lib/playerCatalogParams"
import * as profilePositions from "../../../lib/playerProfilePositions"

const link = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) =>
  createElement("a", { href, className }, children)
const image = ({ alt }: { alt: string }) => createElement("span", null, alt)
const marker = (name: string) => function SectionMarker() {
  return createElement("section", { "data-section": name }, name)
}

function detailPage(profile: PlayerProfile | null) {
  const notFoundSignal = new Error("NOT_FOUND")
  const pageModule = loadCatalogModule<{
    default: (props: { params: Promise<{ slug: string }> }) => Promise<ReactNode>
  }>("app/[locale]/jogadores/[slug]/page.tsx", {
    "next/link": link,
    "next/navigation": { notFound: () => { throw notFoundSignal } },
    "../../../../services/fc27EconomicRead.server": { readFC27Economics: async () => undefined },
    "../../../../services/playerService": { getPlayerBySlug: async () => profile },
    "../../../components/PlayerHeader": marker("header"),
    "../../../components/PlayerQuickProfile": marker("quick-profile"),
    "../../../components/PlayerPositions": marker("outfield-positions"),
    "../../../components/ScoutAnalysis": marker("outfield-analysis"),
    "../../../components/PlayerAttributes": marker("persisted-attributes"),
    "../../../components/PlayerGoalkeeperAttributes": marker("goalkeeper-attributes"),
    "../../../components/GoalkeeperScoutAnalysis": marker("goalkeeper-analysis"),
    "../../../components/PlayerPlayStyles": marker("playstyles"),
    "../../../components/PlayerActions": () => null,
  })
  return { render: () => pageModule.default({ params: Promise.resolve({ slug: "fixture" }) }), notFoundSignal }
}

test("missing player invokes App Router notFound instead of rendering a success page", async () => {
  const page = detailPage(null)
  await assert.rejects(page.render(), (error: unknown) => error === page.notFoundSignal)
})

test("incomplete player renders explicit feedback without entering attribute components", async () => {
  const page = detailPage(mapDatabasePlayerProfile(catalogPlayer({ attributes: null })))
  const html = renderToStaticMarkup(await page.render())
  assert.match(html, /Perfil incompleto/)
  assert.match(html, /Jogador de teste/)
  assert.doesNotMatch(html, /outfield-|data-section/)
})

test("goalkeeper uses its dedicated factual empty state and never enters outfield attributes or analysis", async () => {
  const page = detailPage(mapDatabasePlayerProfile(catalogPlayer({ position: "GOL" })))
  const html = renderToStaticMarkup(await page.render())
  assert.match(html, /data-section="header"/)
  assert.match(html, /data-section="quick-profile"/)
  assert.match(html, /data-section="playstyles"/)
  assert.doesNotMatch(html, /data-section="goalkeeper-analysis"/)
  assert.match(html, /data-section="goalkeeper-attributes"/)
  assert.doesNotMatch(html, /data-section="persisted-attributes"/)
  assert.doesNotMatch(html, /outfield-/)
})
test('keeper profile with only five native stats reaches the full page without an incomplete guard',async()=>{
 const profile=mapDatabasePlayerProfile(catalogPlayer({position:'GOL',attributes:null,goalkeeperAttributes:{diving:80,handling:81,kicking:82,positioning:83,reflexes:84,provider:'ea-fc27-bundled-db',observedAt:new Date('2026-12-04T00:00:00Z')}}))
 const html=renderToStaticMarkup(await detailPage(profile).render());assert.match(html,/goalkeeper-attributes/);assert.match(html,/data-section="header"/);assert.doesNotMatch(html,/Perfil incompleto|outfield-/)
})

test("outfield player keeps the existing analysis and attribute sections", async () => {
  const html = renderToStaticMarkup(await detailPage(mapDatabasePlayerProfile(catalogPlayer())).render())
  assert.match(html, /outfield-positions/)
  assert.match(html, /outfield-analysis/)
  assert.match(html, /persisted-attributes/)
})

test("card keeps market absences honest and actions outside its main link", () => {
  type Props = Parameters<typeof import("../../../app/components/PlayerCard").default>[0]
  const { default: Card } = loadCatalogModule<{ default: ComponentType<Props> }>(
    "app/components/PlayerCard.tsx", {
      "next/link": link, "./PlayerImage": image,
      "./PlayerActions": () => createElement("button", { type: "button" }, "Favoritar"),
      "../../utils/formatCurrency": { formatCurrency },
    },
  )
  const profile = mapDatabasePlayerProfile(catalogPlayer({ marketValue: BigInt(50_000_000) }))
  if (profile.status !== "ready") assert.fail("expected ready")
  const props = { ...profile.player, club: null }
  const html = renderToStaticMarkup(createElement(Card, props))
  assert.match(html, /OVR EA/)
  assert.doesNotMatch(html, /TENDÊNCIA|Estável|OVR ATUAL|OVR FUTSCOUT/)
  assert.match(html, /<button[^>]*>Favoritar<\/button><div class="playerCardLink">/)
  assert.doesNotMatch(html, /<a\b[^>]*>[^]*<button/)
  assert.doesNotMatch(html, /OVR FUTSCOUT|Forma/)
  assert.match(html, /Salário semanal<\/span><strong class="economicValue cardMoney">—<\/strong>/)
})

test("header labels the base EA overall and renders economic fields without inventing market stability", () => {
  type Props = Parameters<typeof import("../../../app/components/PlayerHeader").default>[0]
  const { default: Header } = loadCatalogModule<{ default: ComponentType<Props> }>(
    "app/components/PlayerHeader.tsx", {
      "./PlayerImage": image,
      "../../lib/playerProfilePositions": profilePositions,
      "./CountryFlag": ({ country }: { country: string | null }) => createElement("span", null, country),
      "../../utils/formatCurrency": { formatCurrency },
      "../../utils/getOverallDifference": { getOverallDifference },
    },
  )
  const profile = mapDatabasePlayerProfile(catalogPlayer({ marketValue: BigInt(50_000_000) }))
  if (profile.status !== "ready") assert.fail("expected ready")
  const html = renderToStaticMarkup(createElement(Header, { player: profile.player }))
  assert.match(html, /OVR EA/)
  assert.match(html, /<dl class="careerFields economicSummary" aria-label="Dados econômicos"/)
  assert.match(html, /<dt class="economicLabel">Valor de mercado<\/dt><dd class="economicValue">€ 50M<\/dd>/)
  assert.match(html, /<dt class="economicLabel">Salário semanal<\/dt><dd class="economicValue">—<\/dd>/)
  assert.match(html, /<dt class="economicLabel">Contrato até<\/dt><dd class="economicValue">—<\/dd>/)
  assert.match(html, /<dt class="economicLabel">Cláusula de rescisão<\/dt><dd class="economicValue">—<\/dd>/)
  assert.doesNotMatch(html, /OVR ATUAL|Estável/)
})

test("Home has no placeholder links or unsupported coverage claims", async () => {
  const { default: Home } = loadCatalogModule<{ default: (props: { params?: Promise<{ locale: string }> }) => Promise<ReactNode> }>(
    "app/[locale]/page.tsx", {
      "next/server": { connection: async () => {} },
      "next/link": link,
      "../../services/homeDiscovery.server": { getHomeDiscovery: async () => homeDiscoveryFixture() },
      "../components/HomeSearch": marker("home-search"),
      "../components/PlayerCard": marker("card"),
    },
  )
  const html = await renderSettledMarkup(await Home({}))
  assert.doesNotMatch(html, /href="#"|70\.000\+|900\+|60\+|24H|compare atletas/)
  assert.match(html, /href="\/pt\/jogadores\?membershipContext=GAME"/)
  assert.doesNotMatch(html, /class="sidebar"|class="menu"/)
  assert.match(html, /Nenhum jogador em destaque disponível/)
})

test("player search retains compact primary fields and groups supported advanced controls", () => {
  const { default: Search } = loadCatalogModule<typeof import("../../../app/components/PlayersSearch")>(
    "app/components/PlayersSearch.tsx", {
      react: { ...React, useState: (initial: unknown) => [initial, () => {}], useTransition: () => [false, () => {}] },
      "next/navigation": { useRouter: () => ({ push: () => {} }) },
      "../../lib/playerCatalogParams": catalogParams,
    },
  )
  const html = renderToStaticMarkup(createElement(Search, { playerCount: 0, leagues: [], applied: { search: "applied", clubState: "FREE_AGENT" } }))
  const form = html.match(/<form[\s\S]*?<\/form>/)?.[0] ?? ""
  assert.deepEqual([...form.matchAll(/name="([^"]+)"/g)].map(match => match[1]),
    ["search", "membershipContext", "clubState", "position", "league", "currentClub", "sort"])
  assert.match(form, /value="FREE_AGENT" selected=""/)
  assert.match(form, /Buscar jogadores/)
  assert.match(form, />Limpar<\/a>/)
  assert.doesNotMatch(form, /catalogMoreFilters|Mais filtros|Buscas salvas/)
  for (const field of ["minAge", "maxAge", "minOverall", "maxOverall", "minWeeklyWage", "fcIq", "playStyle"]) assert.ok(!form.includes(`name="${field}"`))
  assert.doesNotMatch(form, /name="economicContext"/)
})

test('position filter chips use the locale label while preserving the canonical query code', () => {
  const { default: Search } = loadCatalogModule<typeof import('../../../app/components/PlayersSearch')>(
    'app/components/PlayersSearch.tsx', {
      react: { ...React, useState: (initial: unknown) => [initial, () => {}], useTransition: () => [false, () => {}] },
      'next/navigation': { useRouter: () => ({ push: () => {} }) },
      '../../lib/playerCatalogParams': catalogParams,
    },
  )
  for (const locale of ['pt', 'en'] as const) {
    const html = renderToStaticMarkup(createElement(Search, { locale, playerCount: 1, applied: { position: 'ATA', membershipContext: 'REAL' } }))
    assert.match(html, locale === 'en' ? /Position: ST ×/ : /Posição: ATA ×/)
    assert.match(html, locale === 'en' ? /<strong>1<\/strong> player found/ : /<strong>1<\/strong> jogador encontrado/)
    assert.match(html, /value="ATA" selected=""/)
    assert.match(html, new RegExp(`href="/${locale}/jogadores\\?membershipContext=REAL"`))
    if (locale === 'en') assert.doesNotMatch(html, /Position: ATA/)
  }
})
