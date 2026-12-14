import assert from "node:assert/strict"
import test from "node:test"
import { createElement, isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import * as selections from "../../../lib/playerSelections"
import * as navigation from "../../../lib/connectedNavigation"

const link = ({ href, children }: { href: string; children: ReactNode }) => createElement("a", { href }, children)
const urls = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map(match => new URL(match[1].replaceAll("&amp;", "&"), "https://example.invalid"))
type Control = { children?: ReactNode; onClick?: () => void }
function controls(node: ReactNode): ReactElement<Control>[] {
  if (Array.isArray(node)) return node.flatMap(controls)
  if (!isValidElement<Control>(node)) return []
  return [node, ...controls(node.props.children)]
}

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: comparison dock preserves direct catalogue filters and validates forwarded context`, () => {
    let path = `/${locale}/jogadores`
    let search = new URLSearchParams("position=MC&page=3&sort=name-asc&private=omit")
    let slugs = ["fixture-a", "fixture-b"]
    const { default: Dock } = loadCatalogModule<typeof import("../../../app/components/ComparisonDock")>("app/components/ComparisonDock.tsx", {
      "next/link": link, "../../lib/playerSelections": selections, "../../lib/connectedNavigation": navigation,
      "next/navigation": { usePathname: () => path, useSearchParams: () => search },
      "./usePlayerSelections": { usePlayerSelections: () => ({ ready: true, slugs }) },
    })
    const context = "position=MC&page=3&sort=name-asc"
    const compare = urls(renderToStaticMarkup(createElement(Dock, { locale })))[0]
    assert.equal(compare.pathname, `/${locale}/comparar`)
    assert.equal(compare.searchParams.get("players"), "fixture-a,fixture-b")
    assert.equal(compare.searchParams.get("catalog"), context)
    slugs = ["fixture-a"]
    assert.equal(urls(renderToStaticMarkup(createElement(Dock, { locale })))[0].search.slice(1), context)
    path = `/${locale}/jogadores/fixture-a`
    search = new URLSearchParams({ catalog: context })
    slugs = ["fixture-a", "fixture-b"]
    assert.equal(urls(renderToStaticMarkup(createElement(Dock, { locale })))[0].searchParams.get("catalog"), context)
    search = new URLSearchParams({ catalog: "x".repeat(4001) })
    assert.equal(urls(renderToStaticMarkup(createElement(Dock, { locale })))[0].searchParams.has("catalog"), false)
  })

  test(`${locale}: comparison links and removal retain the originating search`, () => {
    const replacements: string[] = []
    const store = selections.createPlayerSelectionStore(() => undefined, "comparison-test", 2)
    store.toggle("fixture-a"); store.toggle("fixture-b")
    const context = "position=MC&page=3"
    const search = new URLSearchParams({ players: "fixture-a,fixture-b", catalog: context })
    const { default: Selection } = loadCatalogModule<typeof import("../../../app/components/ComparisonSelection")>("app/components/ComparisonSelection.tsx", {
      "next/link": link, "../../lib/playerSelections": selections, "../../lib/connectedNavigation": navigation,
      "next/navigation": { useSearchParams: () => search, useRouter: () => ({ replace: (href: string) => replacements.push(href) }) },
      "./usePlayerSelections": { usePlayerSelections: () => ({ ready: true, slugs: ["fixture-a", "fixture-b"], toggle: store.toggle }) },
    })
    const tree = Selection({ locale })
    const links = urls(renderToStaticMarkup(tree))
    assert.equal(links[0].searchParams.get("catalog"), context)
    assert.equal(links[1].pathname, `/${locale}/jogadores`)
    assert.equal(links[1].search.slice(1), context)
    controls(tree).find(node => node.type === "button")!.props.onClick!()
    const target = new URL(replacements[0], "https://example.invalid")
    assert.equal(target.searchParams.get("players"), "fixture-b")
    assert.equal(target.searchParams.get("catalog"), context)
    assert.deepEqual(selections.parseStoredPlayers(store.getSnapshot(), 2), ["fixture-b"])
  })
}
