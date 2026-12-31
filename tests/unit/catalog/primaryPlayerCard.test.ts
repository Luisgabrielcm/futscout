import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { leagueClubsHref } from "../../../lib/connectedNavigation"
import * as comparisonNavigation from "../../../lib/comparisonNavigation"
import type { Player } from "../../../types/player"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

function link({ children, prefetch: _prefetch, ...props }: { children?: ReactNode; href: string; prefetch?: boolean }) {
  void _prefetch
  return createElement("a", props, children)
}
const player = {
  id: "player-fixture", slug: "player-fixture", name: "Jogador de teste", position: "ATA",
  secondaryPositions: ["PE"], nationality: "Brasil", age: 25, baseOverall: 85, potential: 90,
  club: { name: "Clube de teste", slug: "clube-de-teste", imageUrl: null }, clubShirtNumber: 9,
  league: "Liga de teste", leagueSlug: "liga-de-teste", marketValue: 50_000_000,
  transferContext: "GAME",
} as Player
const dependencies = {
  "next/link": link,
  "./PlayerImage": () => null, "./ClubBadge": () => null, "./CountryFlag": () => null,
  "./LeagueLogo": () => createElement("span", { "data-league-logo": true }),
  "./EaAvailability": () => null,
  "./PlayerActions": () => createElement("button", { type: "button" }, "Comparar"),
}
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>("app/components/PlayerCard.tsx", dependencies)

test("league links target the clubs section and preserve locale and membership", () => {
  assert.equal(leagueClubsHref("pt", "premier-league", "GAME"), "/pt/ligas/premier-league?membershipContext=GAME#clubes")
  assert.equal(leagueClubsHref("en", "premier-league", "REAL"), "/en/ligas/premier-league?membershipContext=REAL#clubes")
  assert.equal(leagueClubsHref("pt", "resto-do-mundo", "GAME"), "/pt/clubes?membershipContext=GAME&league=resto-do-mundo")
  assert.equal(leagueClubsHref("pt", null), null)
})

test("league name and logo share an independent link; unknown league identity stays non-clickable", () => {
  for (const [locale, context] of [["pt", "GAME"], ["en", "REAL"]] as const) {
    const props = { ...player, leagueSlug: player.leagueSlug, club: player.club!.name, locale, transferContext: context }
    const html = context === "GAME" ? renderToStaticMarkup(createElement(Card, props)) :
      renderToStaticMarkup(createElement(Card, { ...props, leagueSlug: "real-league" }))
    assert.match(html, new RegExp(`href="/${locale}/ligas/${context === "GAME" ? "liga-de-teste" : "real-league"}\\?membershipContext=${context}#clubes"`))
    const leagueLink=html.match(/<a[^>]*class="cardTeamLeague"[^>]*>(.*?)<\/a>/)?.[1]
    assert.ok(leagueLink)
    assert.equal((leagueLink.match(/data-league-logo="true"/g)??[]).length,1)
    assert.match(leagueLink, /<span class="competitionName">Liga de teste<\/span>/)
    const missing = renderToStaticMarkup(createElement(Card, { ...props, leagueSlug: null }))
    assert.match(missing, /<span class="cardTeamLeague">/)
    assert.doesNotMatch(missing, /<a[^>]*class="cardTeamLeague"/)
  }
})

test("catalogue and alternatives use the same full card and preserve all four metrics", async () => {
  const { default: CatalogCards } = loadCatalogModule<typeof import("../../../app/components/CatalogPlayerCards")>(
    "app/components/CatalogPlayerCards.tsx", { "server-only": {}, "./PlayerCard": Card })
  const { default: Alternatives } = loadCatalogModule<typeof import("../../../app/components/PlayerAlternatives")>(
    "app/components/PlayerAlternatives.tsx", {
      "next/link": link, "../../lib/comparisonNavigation": comparisonNavigation, "./PlayerCard": Card,
      "../../services/playerAlternatives.server": { getPlayerAlternatives: async () => [player] },
    })
  const catalog = renderToStaticMarkup(createElement(CatalogCards, { locale: "pt", players: [player], catalogContext: "" }))
  const alternatives = renderToStaticMarkup(await Alternatives({ reference: player, locale: "pt" }))
  assert.ok(alternatives.includes(catalog))
  assert.match(catalog, /playerCardMetrics/)
  assert.match(catalog, /OVR EA/)
  assert.match(catalog, /Potencial/)
  assert.match(catalog, /Valor de mercado/)
  assert.match(catalog, /Salário semanal/)
  assert.match(catalog, /membershipContext=GAME#clubes/)
})

test("alternative comparison routes preserve the selected slot, context and statistics", async () => {
  const { default: Alternatives } = loadCatalogModule<typeof import("../../../app/components/PlayerAlternatives")>(
    "app/components/PlayerAlternatives.tsx", {
      "next/link": link, "../../lib/comparisonNavigation": comparisonNavigation,
      "./PlayerCard": ({ comparisonHref }: { comparisonHref?: string | null }) => createElement("span", { "data-compare-href": comparisonHref }),
      "../../services/playerAlternatives.server": { getPlayerAlternatives: async () => [player] },
    })
  const html = renderToStaticMarkup(await Alternatives({ reference: player, locale: "en", context: "REAL",
    selection: ["first-player", "second-player"], slot: 0, mode: "cheaper", query: "test", statistics: { statSeason: "2025" } }))
  assert.match(html, /data-compare-href="\/en\/comparar\?players=first-player%2Cplayer-fixture&amp;context=REAL&amp;alternatives=cheaper&amp;statSeason=2025"/)
  const choice = html.match(/data-compare-href="([^"]+)"/)?.[1]
  assert.ok(choice)
  assert.equal(new URL(choice.replaceAll('&amp;', '&'), 'https://fixture.invalid').searchParams.get('q'), null, "selecting an alternative closes the old search")
})

test("compare actions retain standard favorite and comparison buttons or the replacement link", () => {
  const { default: Actions } = loadCatalogModule<typeof import("../../../app/components/PlayerActions")>(
    "app/components/PlayerActions.tsx", { react: React, "next/link": link, "./PlayerFavoriteLists": () => null,
      "./usePlayerSelections": { usePlayerMarked: () => ({ ready: true, marked: false }) },
    })
  const props = { locale: "pt" as const, slug: player.slug, name: player.name }
  const standard = renderToStaticMarkup(createElement(Actions, props))
  assert.match(standard, /<button[^>]*>[^<]*Favoritar<\/button>/)
  assert.match(standard, /<button[^>]*>Comparar<\/button>/)
  const replace = renderToStaticMarkup(createElement(Actions, { ...props, comparisonHref: "/pt/comparar?players=a%2Cb" }))
  assert.match(replace, /<a[^>]*class="[^"]*playerActionCompareLink"[^>]*href="\/pt\/comparar\?players=a%2Cb"[^>]*>Comparar<\/a>/)
  assert.match(replace, /Favoritar/)
  const alreadySelected = renderToStaticMarkup(createElement(Actions, { ...props, comparisonHref: null }))
  assert.doesNotMatch(alreadySelected, />Comparar<\//)
})

test("alternative discovery hydrates economics only for the eight displayed players in ranking order", async () => {
  const original = { playerId: "reference", position: "ATA", positions: ["ATA"], available: true, overall: 85, attributes: {} }
  const rows = [original, ...Array.from({ length: 10 }, (_, i) => ({ ...original, playerId: `candidate-${i}` }))]
  const calls: { count: number; skip?: boolean; context?: string }[] = []
  const { getPlayerAlternatives } = loadCatalogModule<typeof import("../../../services/playerAlternatives.server")>(
    "services/playerAlternatives.server.ts", {
      "server-only": {},
      "../lib/playerSimilarity": { tacticalDistance: (a: { id: string }, b: { id: string }) => a.id === b.id ? null : Number(b.id.split("-")[1]) },
      "../lib/similarGamePlayers": { gameComparisonPositions: () => ({ positions: ["ATA"], related: [] }) },
      "../lib/snapshotPositionIndex": { snapshotPositionIndex: (candidates: unknown[]) => () => candidates },
      "../lib/fc27PlayStyleSemantics": { FC27_TRAIT_FIELDS: [], explicitPlayStyle: () => ({}) },
      "../lib/fc27OfficialPlayStyleMasks.json": [],
      "../lib/selectedEaCatalog.server": { selectedEaCatalog: () => ({ players: Object.fromEntries(rows.map(row => [row.playerId, row])) }) },
      "../lib/realEconomicGameFallback": { gameMarketReferenceEur: () => undefined },
      "./playerService": {
        getPlayers: async (params: { pageSize: number; membershipContext?: string }, scope: { playerIds: string[]; skipEconomics?: boolean }) => {
          calls.push({ count: params.pageSize, skip: scope.skipEconomics, context: params.membershipContext })
          return { players: [...scope.playerIds].reverse().map(id => ({
            ...player, id, slug: id, marketValue: scope.skipEconomics ? null : 50_000_000,
          })) }
        },
      },
    })
  const result = await getPlayerAlternatives({ ...player, id: "reference" }, "en", "REAL", "similar")
  assert.deepEqual(calls, [{ count: 10, skip: true, context: "REAL" }, { count: 8, skip: undefined, context: "REAL" }])
  assert.deepEqual(result.map(value => value.id), Array.from({ length: 8 }, (_, i) => `candidate-${i}`))
  assert.ok(result.every(value => value.marketValue === 50_000_000))
})
