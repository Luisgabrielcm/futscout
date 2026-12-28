import test from "node:test"
import assert from "node:assert/strict"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { gameFavoritesCatalog, gameFavoritesHref } from "../../../lib/favoritesNavigation"
import { createPlayerSelectionStore, FAVORITES_KEY, COMPARISON_KEY, FAVORITES_LIMIT } from "../../../lib/playerSelections"
import { createScoutWorkspace } from "../../../lib/scoutWorkspace"
import { t } from "../../../lib/i18n"

const link = ({ children, ...props }: { children?: ReactNode; href: string; prefetch?: boolean }) => {
  const attributes = { ...props }
  delete attributes.prefetch
  return createElement("a", attributes, children)
}

test("favorites navigation keeps Game filters and never relabels Real filters as Game", () => {
  assert.equal(gameFavoritesCatalog("membershipContext=REAL&search=Haaland"), "")
  assert.equal(gameFavoritesCatalog("membershipContext=GAME&economicContext=REAL"), "")
  const filters = "search=Haaland&membershipContext=GAME"
  assert.equal(new URLSearchParams(gameFavoritesCatalog(filters)).get("search"), "Haaland")
  const href = new URL(gameFavoritesHref("en", ["erling-haaland"], "targets", filters), "https://example.invalid")
  assert.equal(href.pathname, "/en/favoritos")
  assert.equal(href.searchParams.get("context"), "GAME")
  assert.equal(href.searchParams.get("list"), "targets")
  assert.equal(href.searchParams.get("players"), "erling-haaland")
  assert.equal(href.searchParams.get("catalog"), gameFavoritesCatalog(filters))
})

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: old Real favorites URLs redirect before any Real player read`, async () => {
    let destination = "", calls = 0
    const signal = new Error("redirect")
    const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/favoritos/page")>("app/[locale]/favoritos/page.tsx", {
      "next/navigation": { redirect: (href: string) => { destination = href; throw signal } },
      "../../../services/playerSelectionService": { getContextualSelectedPlayers: () => { calls++; return [] } },
      "../../components/DirectoryCatalog": { DirectoryNav: () => null },
      "../../components/FavoritesView": () => null,
      "../../components/PlayerCard": () => null,
    })
    await assert.rejects(Page({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ context: "REAL", players: "erling-haaland", list: "targets", catalog: "membershipContext=REAL&search=Real" }) }), e => e === signal)
    const url = new URL(destination, "https://example.invalid")
    assert.equal(url.pathname, `/${locale}/favoritos`)
    assert.equal(url.searchParams.get("context"), "GAME")
    assert.equal(url.searchParams.get("players"), "erling-haaland")
    assert.equal(url.searchParams.get("list"), "targets")
    assert.equal(url.searchParams.has("catalog"), false)
    assert.equal(calls, 0)
  })

  test(`${locale}: header has the approved introduction and resolves only Game cards`, async () => {
    const calls: unknown[][] = []
    const { default: Page } = loadCatalogModule<typeof import("../../../app/[locale]/favoritos/page")>("app/[locale]/favoritos/page.tsx", {
      "next/navigation": { redirect: () => { throw new Error("unexpected redirect") } },
      "../../../services/playerSelectionService": { getContextualSelectedPlayers: async (...args: unknown[]) => { calls.push(args); return [{ id: "ea-239085", slug: "erling-haaland" }] } },
      "../../components/DirectoryCatalog": { DirectoryNav: () => null },
      "../../components/FavoritesView": ({ children }: { children: ReactNode }) => children,
      "../../components/PlayerCard": ({ transferContext }: { transferContext: string }) => createElement("span", { "data-context": transferContext }, "Haaland"),
    })
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale }), searchParams: Promise.resolve({ context: "GAME", players: "erling-haaland", catalog: "membershipContext=GAME&search=Haaland" }) }))
    assert(html.includes(t(locale, "favoritesIntro")))
    assert.match(html, /data-context="GAME"/)
    assert.deepEqual(JSON.parse(JSON.stringify(calls)), [[["erling-haaland"], FAVORITES_LIMIT, locale, "GAME"]])
  })

  for (const populated of [false, true]) test(`${locale}: ${populated ? "filled" : "empty"} lists keep storage and comparison intact`, () => {
    const data = new Map<string, string>()
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value) } }
    const workspace = createScoutWorkspace(() => storage)
    const favorites = createPlayerSelectionStore(() => storage, FAVORITES_KEY, FAVORITES_LIMIT)
    const comparison = createPlayerSelectionStore(() => storage, COMPARISON_KEY, 2)
    workspace.saveList("targets", "Alvos")
    workspace.visit("/favoritos?context=REAL&list=targets")
    if (populated) { favorites.toggle("erling-haaland"); workspace.toggleListPlayer("targets", "erling-haaland"); comparison.toggle("erling-haaland") }
    const before = [...data]
    const slugs = populated ? ["erling-haaland"] : []
    const { default: View } = loadCatalogModule<typeof import("../../../app/components/FavoritesView")>("app/components/FavoritesView.tsx", {
      "next/link": link,
      react: { useEffect: () => {} },
      "next/navigation": { useRouter: () => ({ replace: () => {}, push: () => {} }) },
      "./usePlayerSelections": { usePlayerSelections: () => ({ slugs, ready: true, toggle: favorites.toggle }) },
      "./useScoutWorkspace": { scoutWorkspace: workspace, useFavoriteLists: () => JSON.parse(workspace.listsSnapshot()) },
    })
    const html = renderToStaticMarkup(View({ locale, context: "REAL", requested: slugs, availableSlugs: slugs, listId: "targets", catalog: "membershipContext=REAL", children: populated ? createElement("a", { href: `/${locale}/comparar?context=GAME` }, "Comparar") : null }))
    assert.match(html, /EA FC 27/)
    assert.doesNotMatch(html, />Vida real<|>Real life</)
    assert(html.includes(populated ? "erling-haaland" : locale === "pt" ? "Lista vazia" : "Empty list"))
    assert(html.includes(locale === "pt" ? "Gerenciar listas" : "Manage lists"))
    const destinations = [...html.matchAll(/href="([^"]*favoritos[^"]*)"/g)].map(x => new URL(x[1].replaceAll("&amp;", "&"), "https://example.invalid"))
    assert(destinations.length >= 2)
    assert(destinations.every(url => url.searchParams.get("context") === "GAME" && !url.searchParams.has("catalog")))
    assert.deepEqual([...data], before, "render must not migrate or rewrite favorites, Real resume entries, lists or comparison")
  })
}
