import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import * as selections from "../../../lib/playerSelections"
import * as comparison from "../../../lib/playerComparison"
import type { SelectedPlayer } from "../../../types/playerSelection"
import { formatCurrency } from "../../../utils/formatCurrency"

type TestLinkProps = { href: string; children: ReactNode; prefetch?: boolean }
const link = ({ children, ...props }: TestLinkProps) => {
  const attributes = { ...props }
  delete attributes.prefetch
  return createElement("a", attributes, children)
}
const image = ({ alt }: { alt: string }) => createElement("span", null, alt)
const card = (player: SelectedPlayer) => createElement("article", null, createElement("a", { href: "/pt/jogadores/" + player.slug }, player.name))
const selected = (slug: string, changes: Partial<SelectedPlayer> = {}): SelectedPlayer => ({
  id: slug, slug, name: "Jogador " + slug, position: "MC", age: null, club: null,
  baseOverall: 80, dynamicOverall: null, potential: null, marketValue: null,
  form: null, valueTrend: null, attributes: null, ...changes,
})
const { default: Comparison } = loadCatalogModule<typeof import("../../../app/components/PlayerComparison")>(
  "app/components/PlayerComparison.tsx", {
    "next/link": link, "./PlayerImage": image, "./PlayerActions": () => null,
    "../../lib/playerComparison": comparison, "../../utils/formatCurrency": { formatCurrency },
  },
)

test('Game FC IQ comparison labels only the player actually bound to the source', () => {
  const html=renderToStaticMarkup(createElement(Comparison,{players:[selected('a',{fcIq:{status:'SPECIALIZED',roles:[{code:106,position:'LD',name:'Ala atacante',familiarity:'++',assignedFocus:null,evidence:'USER_TRANSCRIBED_VISUAL',rosterVersion:'1199'}],unresolved:[107]}}),selected('b')]}))
  assert.match(html,/fcIqLevel=normal[^>]*>Ala atacante<\/a>/)
  assert.equal((html.match(/fcIqLevel=plusplus/g)??[]).length,1)
  assert.match(html,/FC IQ · EA FC/)
  assert.doesNotMatch(html,/Sai jogando/)
})

test('Game comparison distinguishes unavailable, no specialization and withheld conflict, without claiming no basic roles',()=>{
  const empty=renderToStaticMarkup(createElement(Comparison,{players:[selected('a'),selected('b')]}))
  assert.match(empty,/FC IQ · EA FC/);assert.doesNotMatch(empty,/fcIqLevel=/)
  const states=renderToStaticMarkup(createElement(Comparison,{players:[selected('a',{fcIq:{status:'NO_SPECIALIZATION',roles:[],unresolved:[]}}),selected('b',{fcIq:{status:'WITHHELD_CONFLICT',roles:[],unresolved:[]}})]}))
  assert.match(states,/Sem especialização/);assert.match(states,/Identidade em revisão/)
  const real=renderToStaticMarkup(createElement(Comparison,{players:[selected('a',{transferContext:'REAL'}),selected('b',{transferContext:'REAL'})]}))
  assert.match(real,/FC IQ · EA FC/)
})

function comparePage(players: SelectedPlayer[], nextLink = link) {
  const calls: unknown[] = []
  const page = loadCatalogModule<typeof import("../../../app/[locale]/comparar/page")>("app/[locale]/comparar/page.tsx", {
    "next/link": nextLink, "../../components/DirectoryCatalog": { DirectoryNav: ({ children }: { children?: ReactNode }) => createElement(React.Fragment, null, children) },
    "../../components/PlayerCard": card, "../../components/PlayerComparison": Comparison,
    "../../components/ComparisonSelection": () => null,
    "../../components/PlayerAlternatives": () => null,
    "../../../services/playerService": { getPlayers: async () => ({ players: [] }) },
    "../../../services/playerSelectionService": { getComparisonPlayers: async (...args: unknown[]) => { calls.push(args); return players } },
    "../../../lib/playerSelections": selections,
  })
  return { page, calls }
}

test("comparison destinations and profiles load on navigation in both contexts and locales", async () => {
  for (const locale of ["pt", "en"] as const) for (const context of ["GAME", "REAL"] as const) {
    const links: { href: string; prefetch?: boolean }[] = []
    const nextLink = (props: TestLinkProps) => {
      links.push({ href: props.href, prefetch: props.prefetch })
      return link(props)
    }
    const players: [SelectedPlayer, SelectedPlayer] = [selected("a"), selected("b")]
    const fixture = comparePage(players, nextLink)
    const pageHtml = renderToStaticMarkup(await fixture.page.default({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ players: "a,b", context }) }))
    const { default: ScopedComparison } = loadCatalogModule<typeof import("../../../app/components/PlayerComparison")>(
      "app/components/PlayerComparison.tsx", {
        "next/link": nextLink, "./PlayerImage": image, "./PlayerActions": () => null,
        "../../lib/playerComparison": comparison, "../../utils/formatCurrency": { formatCurrency },
      },
    )
    renderToStaticMarkup(createElement(ScopedComparison, { locale, context, players }))
    for (const target of ['GAME', 'REAL']) assert(links.some(item => {
      const url = new URL(item.href, 'https://fixture.invalid')
      return url.pathname === `/${locale}/comparar` && url.searchParams.get('players') === 'a,b' && url.searchParams.get('context') === target
    }), 'each context keeps the selected pair')
    assert(links.every(item => item.prefetch === false))
    assert(pageHtml.includes(`data-return-fallback="/${locale}/jogadores?membershipContext=${context}"`))
    for (const slug of ["a", "b"]) assert(pageHtml.includes(`href="/${locale}/jogadores/${slug}${context === "REAL" ? "/vida-real" : ""}"`), 'profile links are retained in the single player identity area')
  }
})

test("comparison empty URL renders selection guidance instead of an empty table", async () => {
  const f = comparePage([])
  const html = renderToStaticMarkup(await f.page.default({ searchParams: Promise.resolve({}) }))
  assert.equal((html.match(/type="search"/g) ?? []).length, 2)
  assert.match(html, /Primeiro jogador/)
  assert.match(html, /Segundo jogador/)
  assert.equal((html.match(/Pesquise um jogador acima/g) ?? []).length, 2)
  assert.doesNotMatch(html, /Comparar agora/)
  assert.doesNotMatch(html, /<select[^>]*name="slot"|>Vaga</)
  assert.doesNotMatch(html, /<table/)
})

test("comparison with one player renders the player and asks for the second", async () => {
  const f = comparePage([selected("a")])
  const html = renderToStaticMarkup(await f.page.default({ searchParams: Promise.resolve({ players: "a" }) }))
  assert.match(html, /Segundo jogador/)
  assert.match(html, /href="\/pt\/jogadores\/a"/)
  assert.doesNotMatch(html, /<table/)
})

test("comparison URL is bounded before the service; two players render a semantic table", async () => {
  const f = comparePage([selected("b"), selected("a")])
  const html = renderToStaticMarkup(await f.page.default({ searchParams: Promise.resolve({ players: ["b,a,c", "d,e"] }) }))
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls)), [[["b", "a"], "pt", "GAME"]])
  assert.match(html, /<table/)
  assert.match(html, /scope="row"/)
  assert.ok(html.indexOf("Jogador b") < html.indexOf("Jogador a"))
})

test("unknown URL player is identified without inventing its comparison data", async () => {
  const f = comparePage([selected("a")])
  const html = renderToStaticMarkup(await f.page.default({ searchParams: Promise.resolve({ players: "a,missing" }) }))
  assert.match(html, /Jogador não encontrado: missing/)
  assert.doesNotMatch(html, /<table/)
})

test("comparison keeps absences as dashes and ties neutral", () => {
  const html = renderToStaticMarkup(createElement(Comparison, { players: [selected("a"), selected("b")] }))
  assert.match(html, /—/)
  assert.doesNotMatch(html, /comparisonHigher|Maior valor|OVR FutScout/)
})

test("comparison highlights only a greater available numeric value", () => {
  const html = renderToStaticMarkup(createElement(Comparison, {
    players: [selected("a", { baseOverall: 90 }), selected("b")],
  }))
  assert.match(html, /class="comparisonHigher">90/)
  assert.match(html, /aria-label="Maior valor"/)
})

test("a goalkeeper preserves general fields but suppresses outfield attribute comparison", () => {
  const attributes = { pace: 99, shooting: 98, passing: 97, dribbling: 96, defending: 95, physical: 94 }
  const html = renderToStaticMarkup(createElement(Comparison, {
    players: [selected("a", { attributes }), selected("b", { position: "GOL", attributes })],
  }))
  assert.match(html, /Radar de atributos/)
  assert.match(html, /OVR EA/)
  assert.match(html, />99<\/td><th scope="row">Ritmo<\/th><td>—/)
  assert.doesNotMatch(html, /comparisonHigher/)
})

test("two goalkeepers compare native skills without inventing missing values", () => {
  const html = renderToStaticMarkup(createElement(Comparison, { players: [
    selected("a", { position: "GOL", goalkeeperAttributes: { diving: 91, handling: 83, kicking: 70, positioning: 89, reflexes: 94 } }),
    selected("b", { position: "GOL" }),
  ] }))
  assert.match(html, /Elasticidade/)
  assert.match(html, />91<\/td><th scope="row">Elasticidade<\/th><td>—/)
  assert.doesNotMatch(html, /ainda não estão disponíveis/)
})

test("comparison displays FC27 salary and annual contract, keeping a zero clause unknown", () => {
  const html = renderToStaticMarkup(createElement(Comparison, { players: [
    selected("a", { careerEconomicCells: { salary: { value: "€ 123.456/semana", source: "EA SPORTS FC 27" }, contract: { value: "2029", source: "EA SPORTS FC 27" }, clause: null } }),
    selected("b"),
  ] }))
  assert.match(html, /123,5K/)
  assert.match(html, /2029/)
  assert.match(html, /<td class="economicValue">—<\/td><th scope="row" class="economicLabel">Cláusula de rescisão<\/th><td class="economicValue">—/)
  assert.doesNotMatch(html, /comparisonHigher/)
})

test("comparison distinguishes Plus and source-bound styles without declaring an empty list absent", () => {
  const html = renderToStaticMarkup(createElement(Comparison, { players: [selected("a", { playStyles: [
    { id: "unmapped-test", name: "Validated style", level: "plus", sourceSnapshot: { edition: "FC27", rosterVersion: "1199", rosterDate: null } },
  ] }), selected("b")] }))
  assert.match(html, /PlayStyle\+/)
  assert.match(html, /PlayStyles · EA FC/)
  assert.doesNotMatch(html, /Sem PlayStyles/)
})

test('comparison preserves confirmed visual absence separately from unknown PlayStyles',()=>{
  const html=renderToStaticMarkup(createElement(Comparison,{players:[selected('a',{playStyleAvailability:{status:'NONE_CONFIRMED',basis:'USER_CONFIRMED_VISUAL'}}),selected('b',{playStyleAvailability:{status:'UNKNOWN'}})]}))
  assert.match(html,/<td>Sem PlayStyles<\/td><th scope="row">PlayStyles · EA FC<\/th><td>—<\/td>/)
})

test('comparison explicitly distinguishes observed absence from a baseline pattern inference',()=>{
  const html=renderToStaticMarkup(createElement(Comparison,{players:[selected('a',{playStyleAvailability:{status:'NONE_CONFIRMED',basis:'USER_CONFIRMED_VISUAL'}}),selected('b',{playStyleAvailability:{status:'NONE_INFERRED',basis:'VISUAL_PATTERN_1199'}})]}))
  assert.match(html,/<td>Sem PlayStyles<\/td><th scope="row">PlayStyles · EA FC<\/th><td>Nenhum identificado<\/td>/)
})

function favoritesView(slugs: string[], ready = true) {
  const navigations: string[] = []
  const effects: (() => void)[] = []
  const removals: string[] = []
  const view = loadCatalogModule<typeof import("../../../app/components/FavoritesView")>("app/components/FavoritesView.tsx", {
    "next/link": link, react: { ...React, useState:(value:unknown)=>[value,()=>{}],useRef:()=>({current:null}),useEffect: (effect: () => void) => { effects.push(effect) } },
    "./FavoritesView.module.css": {},
    "next/navigation": { useRouter: () => ({ replace: (href: string) => { navigations.push(href) } }) },
    "./usePlayerSelections": { usePlayerSelections: () => ({ slugs, ready, toggle: (slug: string) => { removals.push(slug) } }) },
    "../../lib/playerSelections": selections, "./PlayerCard": card,
  })
  return { View: view.default, effects, navigations, removals }
}

test("favorites starts SSR-safe and does not display URL results before reading local storage", () => {
  const f = favoritesView([], false)
  const html = renderToStaticMarkup(createElement(f.View, { requested: ["a"], availableSlugs: ["a"] }, card(selected("a"))))
  assert.match(html, /Carregando seus favoritos locais/)
  assert.doesNotMatch(html, /Jogador a/)
  f.effects.forEach((effect) => effect())
  assert.equal(f.navigations.length, 0)
})

test("favorites empty local storage renders a real catalog link", () => {
  const f = favoritesView([])
  const html = renderToStaticMarkup(createElement(f.View, { requested: [], availableSlugs: [] }, null))
  assert.match(html, /Esta lista ainda não tem jogadores/)
  assert.match(html, /href="\/pt\/jogadores\?membershipContext=GAME"/)
})

test("favorites reconciles local slugs with server results using a safe replace URL", () => {
  const f = favoritesView(["b", "a"])
  const html = renderToStaticMarkup(createElement(f.View, { requested: [], availableSlugs: [] }, null))
  assert.match(html, /Carregando/)
  f.effects.forEach((effect) => effect())
  assert.deepEqual(f.navigations, ["/pt/favoritos?players=b%2Ca&context=GAME"])
})

test("favorites renders resolved players and a removable unavailable-player state", () => {
  const f = favoritesView(["a", "missing"])
  const html = renderToStaticMarkup(createElement(f.View, { requested: ["a", "missing"], availableSlugs: ["a"] }, card(selected("a"))))
  assert.match(html, /href="\/pt\/jogadores\/a"/)
  assert.match(html, /Jogadores indisponíveis/)
  assert.match(html, /aria-label="Remover missing dos favoritos"/)
  buttons(f.View({ requested: ["a", "missing"], availableSlugs: ["a"], children: card(selected("a")) })).at(-1)?.props.onClick?.()
  assert.deepEqual(f.removals, ["missing"])
  f.effects.forEach((effect) => effect())
  assert.equal(f.navigations.length, 0)
})

test("favorites server shell requests the bounded slug set in one service call", async () => {
  const calls: unknown[] = []
  const page = loadCatalogModule<typeof import("../../../app/[locale]/favoritos/page")>("app/[locale]/favoritos/page.tsx", {
    "next/navigation": { redirect: () => { throw new Error("unexpected favorites redirect") } },
    "../../components/DirectoryCatalog": { DirectoryNav: () => null },
    "../../components/FavoritesView": () => null, "../../components/PlayerCard": card, "../../../lib/playerSelections": selections,
    "../../../services/playerSelectionService": { getContextualSelectedPlayers: async (slugs: unknown) => { calls.push(slugs); return [] } },
  })
  const html = renderToStaticMarkup(await page.default({ searchParams: Promise.resolve({ players: "a,a,b", context: "GAME" }) }))
  assert.match(html, /Favoritos/)
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [["a", "b"]])
})

test("real local hook and actions render without window/localStorage during SSR", () => {
  const hook = loadCatalogModule<typeof import("../../../app/components/usePlayerSelections")>("app/components/usePlayerSelections.ts", {
    react: React, "../../lib/playerSelections": selections,
  })
  const { default: Actions } = loadCatalogModule<typeof import("../../../app/components/PlayerActions")>("app/components/PlayerActions.tsx", {
    react: React, "next/link": link, "./usePlayerSelections": hook, "../../lib/playerSelections": selections,
  })
  const html = renderToStaticMarkup(createElement(Actions, { slug: "a", name: "Jogador A" }))
  assert.match(html, /aria-pressed="false"/)
  assert.match(html, /disabled=""/)
  assert.match(html, /Adicionar Jogador A aos favoritos/)
  assert.doesNotMatch(html, /Elencos de|Novo elenco/)
})

test("selection hooks share one browser storage listener per kind", () => {
  const active = new Set<(event: { key: string | null }) => void>()
  const subscriptions: (() => void)[] = []
  let attached = 0
  let detached = 0
  const browser = {
    localStorage: { getItem: () => null, setItem: () => {} },
    addEventListener: (_name: string, listener: (event: { key: string | null }) => void) => {
      attached++
      active.add(listener)
    },
    removeEventListener: (_name: string, listener: (event: { key: string | null }) => void) => {
      detached++
      active.delete(listener)
    },
  }
  const hook = loadCatalogModule<typeof import("../../../app/components/usePlayerSelections")>("app/components/usePlayerSelections.ts", {
    react: {
      useMemo: (calculate: () => unknown) => calculate(),
      useSyncExternalStore: (subscribe: (listener: () => void) => () => void, getSnapshot: () => unknown) => {
        subscriptions.push(subscribe(() => {}))
        return getSnapshot()
      },
    },
    "../../lib/playerSelections": selections,
  }, { window: browser })
  for (let i = 0; i < 24; i++) {
    hook.usePlayerSelections("favorites")
    hook.usePlayerSelections("comparison")
  }
  assert.equal(attached, 2)
  assert.equal(active.size, 2)
  active.forEach(listener => listener({ key: selections.FAVORITES_KEY }))
  subscriptions.forEach(unsubscribe => unsubscribe())
  assert.equal(detached, 2)
  assert.equal(active.size, 0)
})

function buttons(node: ReactNode): React.ReactElement<{ children?: ReactNode; onClick?: () => void }>[] {
  if (Array.isArray(node)) return node.flatMap(buttons)
  if (!React.isValidElement<{ children?: ReactNode; onClick?: () => void }>(node)) return []
  return [...(node.type === "button" ? [node] : []), ...buttons(node.props.children)]
}

function actionsFixture(persist = true) {
  const values = new Map<string, string>()
  const storage = () => persist ? {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  } : undefined
  const stores = {
    favorites: selections.createPlayerSelectionStore(storage, selections.FAVORITES_KEY, 24),
    comparison: selections.createPlayerSelectionStore(storage, selections.COMPARISON_KEY, 2),
    dislikes: selections.createPlayerSelectionStore(storage, "futscout:dislikes:v1", 24),
  }
  let message = ""
  const { default: Actions } = loadCatalogModule<typeof import("../../../app/components/PlayerActions")>("app/components/PlayerActions.tsx", {
    react: { useState: () => [message, (next: string) => { message = next }] }, "next/link": link,
    "../../lib/playerSelections": selections,
    "./usePlayerSelections": { usePlayerMarked: (kind: keyof typeof stores, slug: string, enabled = true) => ({
      marked: enabled && selections.parseStoredPlayers(stores[kind].getSnapshot()).includes(slug),
      ready: true, toggle: stores[kind].toggle,
    }) },
  })
  const render = (slug: string) => Actions({ slug, name: "Jogador " + slug })
  return { render, values, stores }
}

test("favorite button persists a toggle, changes accessible state and removes without navigation", () => {
  const f = actionsFixture()
  buttons(f.render("a"))[0].props.onClick?.()
  assert.equal(f.values.get(selections.FAVORITES_KEY), '["a"]')
  const html = renderToStaticMarkup(f.render("a"))
  assert.match(html, /aria-pressed="true"/)
  assert.match(html, /Remover Jogador a dos favoritos/)
  buttons(f.render("a"))[0].props.onClick?.()
  assert.equal(f.values.get(selections.FAVORITES_KEY), "[]")
})

test("comparison buttons fill two slots without a duplicate per-card link and reject a third until removal", () => {
  const f = actionsFixture()
  buttons(f.render("a"))[1].props.onClick?.()
  buttons(f.render("b"))[1].props.onClick?.()
  assert.equal(f.values.get(selections.COMPARISON_KEY), '["a","b"]')
  const selected = renderToStaticMarkup(f.render("b"))
  assert.match(selected, /aria-pressed="true"/)
  assert.doesNotMatch(selected, /href="[^"]*\/comparar/)
  buttons(f.render("c"))[1].props.onClick?.()
  assert.match(renderToStaticMarkup(f.render("c")), /Dois jogadores selecionados[\s\S]*Trocar jogador/)
  assert.equal(f.values.get(selections.COMPARISON_KEY), '["a","b"]')
  buttons(f.render("a"))[1].props.onClick?.()
  buttons(f.render("c"))[1].props.onClick?.()
  assert.equal(f.values.get(selections.COMPARISON_KEY), '["b","c"]')
})

test("favorite action explains session-only fallback when storage is unavailable", () => {
  const f = actionsFixture(false)
  buttons(f.render("a"))[0].props.onClick?.()
  assert.match(renderToStaticMarkup(f.render("a")), /apenas nesta sessão/)
  assert.equal(f.stores.favorites.getSnapshot(), '["a"]')
})
