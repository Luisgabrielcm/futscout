import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { clubComponents, Flag } from "../../helpers/clubExperienceFixture"
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"

function fixture(locale: "pt" | "en", missing = false) {
  const calls: unknown[] = [], signal = new Error("NOT_FOUND")
  const pageModule = loadCatalogModule<typeof import("../../../app/[locale]/selecoes/[slug]/page")>("app/[locale]/selecoes/[slug]/page.tsx", {
    "next/navigation": { notFound: () => { throw signal } },
    "../../../../services/countryService": { getCountry: async () => missing ? null : { slug: "es", name: "Spain", nationalities: ["Spain", "Espanha"], total: 48 },
      getCountryPlayers: async (...args: unknown[]) => { calls.push(args); return { players: [], page: 2, total: 48, totalPages: 3, pageSize: 24 } } },
    "../../../../services/playerService": { getPlayers: async () => { throw Error("COUNTRY_QUERY_USED_NATIONAL_SQUAD_READER") } },
    "../../../../services/nationalRepresentationCatalog.server": {
      getRealNationalRoster: async () => { throw Error("UNREQUESTED_REAL_NATIONAL_SQUAD") },
      getGameNationalRoster: async () => { throw Error("UNREQUESTED_GAME_NATIONAL_SQUAD") },
    },
    "../../../components/CountryFlag": Flag,
    "../../../components/ClubExperience": clubComponents,
    "../../../components/DirectoryCatalog": {
      DirectoryNav: () => null,
      DirectoryPagination: ({ href, label }: { href: (page: number) => string; label: string }) => createElement("a", { href: href(3) }, label),
    },
  })
  const props = (query: CatalogSearchParams = {}) => ({ params: Promise.resolve({ locale, slug: "es" }), searchParams: Promise.resolve(query) })
  const render = async (node: Promise<ReactNode>) => renderToStaticMarkup(await node)
  return { pageModule, props, calls, signal, render }
}
for (const locale of ["pt", "en"] as const) {
  test(`${locale}: missing nationality stops before player query`, async () => {
    const f = fixture(locale, true)
    await assert.rejects(f.pageModule.default(f.props()), error => error === f.signal)
    assert.equal(f.calls.length, 0)
  })
  test(`${locale}: nationality page preserves published concise copy, localized links and retained sort/search`, async () => {
    const f = fixture(locale)
    const html = await f.render(f.pageModule.default(f.props({ search: "Name", sort: "potential-desc", page: "2" })))
    // Production ec3e621a intentionally removed the explanatory paragraph.
    // Keep the nationality/roster distinction through the actual reader guards.
    assert.match(html, locale === "pt" ? /Jogadores cadastrados: Espanha/ : /Registered players from Spain/)
    assert.doesNotMatch(html, /countryDisclaimer|Não representa uma convocação oficial|not an official squad call-up/)
    const urls = [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => new URL(href.replaceAll("&amp;", "&"), "https://futscout.invalid"))
    assert(urls.some(url => url.pathname === `/${locale}/selecoes` && url.searchParams.get("membershipContext") === "GAME"))
    assert(urls.some(url => url.pathname === `/${locale}/selecoes/es` && url.searchParams.get("search") === "Name" &&
      url.searchParams.get("page") === "3" && url.searchParams.get("sort") === "potential-desc"))
    assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0])), [["Spain", "Espanha"], {
      search: "Name", page: 2, pageSize: 24, sort: "potential-desc", membershipContext: "GAME", economicContext: "GAME",
    }, locale])
  })
}
