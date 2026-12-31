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
  for (const context of ["GAME", "REAL"] as const) test(`${locale}/${context}: published nationality directory keeps its exact population, clean copy, localized links and filters`, async () => {
    const f = fixture(locale)
    const query: CatalogSearchParams = { search: "Name", sort: "potential-desc", page: "2",
      ...(context === "REAL" ? { membershipContext: context, economicContext: context } : {}) }
    const html = await f.render(f.pageModule.default(f.props(query)))
    assert.match(html, locale === "pt" ? /<h1>Espanha<\/h1>/ : /<h1>Spain<\/h1>/)
    assert(html.includes(locale === "pt" ? 'aria-label="Caminho de navegação"' : 'aria-label="Breadcrumb"'))
    assert(html.includes(locale === 'pt' ? 'Países e nacionalidades' : 'Countries and nationalities'))
    assert(html.includes(locale === "pt" ? "Jogadores cadastrados: Espanha" : "Registered players from Spain"))
    assert.match(html, /class="countryTotal"><strong>48<\/strong>/)
    assert.doesNotMatch(html, /class="countryDisclaimer"/)
    const urls = [...html.matchAll(/href="([^"]+)"/g)].map(([, href]) => new URL(href.replaceAll("&amp;", "&"), "https://futscout.invalid"))
    assert(urls.every(url => !url.searchParams.has("squad") && !url.searchParams.has("nationalTeam")))
    assert(urls.some(url => url.pathname === `/${locale}/selecoes` && url.searchParams.get("membershipContext") === context))
    assert(urls.some(url => url.pathname === `/${locale}/selecoes/es` && url.searchParams.get("search") === "Name" &&
      url.searchParams.get("page") === "3" && url.searchParams.get("sort") === "potential-desc"))
    assert.equal(f.calls.length, 1)
    assert.deepEqual(JSON.parse(JSON.stringify(f.calls[0])), [["Spain", "Espanha"], {
      search: "Name", page: 2, pageSize: 24, sort: "potential-desc", membershipContext: context, economicContext: context,
    }, locale])
  })
}
