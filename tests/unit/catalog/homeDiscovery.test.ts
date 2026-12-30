import assert from "node:assert/strict"
import test from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import Form from "next/form"
import Link from "next/link"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { parsePlayerCatalogParams } from "../../../lib/playerCatalogParams"
import * as homeDiscovery from '../../../lib/homeDiscovery'
import * as homeI18n from '../../../lib/i18n/home'

// Render the actual Next Form/Link, without a router, hydration or a database.
const { default: HomeSearch } = loadCatalogModule<typeof import("../../../app/components/HomeSearch")>("app/components/HomeSearch.tsx", {
  "next/form": Form, "next/link": Link,
  '../../lib/homeDiscovery':homeDiscovery,'../../lib/i18n/home':homeI18n,
})
const decode = (value: string) => value.replaceAll("&amp;", "&")

for (const locale of ["pt", "en"] as const) {
  const html = () => renderToStaticMarkup(HomeSearch({ locale }))

  test(`${locale}: home search emits a labeled GET form and named input before hydration`, () => {
    const rendered = html()
    const form = rendered.match(/<form\b[^>]*>[\s\S]*?<\/form>/)?.[0]
    assert.ok(form)
    assert.match(form, /action="\/api\/search\/navigate"/)
    assert.match(form, new RegExp(`name="locale" value="${locale}"`))
    assert.match(form, /role="search"/)
    assert.match(form, locale === "pt" ? /aria-label="Pesquisar jogador, clube ou nacionalidade"/ : /aria-label="Search player, club or nationality"/)
    assert.match(form, /<input[^>]*type="search"[^>]*name="search"/)
    assert.match(form, /maxLength="200"/)
    assert.match(form, /enterKeyHint="search"/)
    assert.match(form, /<button[^>]*type="submit"/)
    assert.match(form, locale === "pt" ? />Buscar<\/button>/ : />Search<\/button>/)
    // Native forms default to GET. No required field: an empty query opens the catalog.
    assert.match(form, /type="hidden" name="context" value="GAME"/)
    assert.doesNotMatch(form, /method="post"|required|javascript:/i)
  })

  test(`${locale}: native query encoding reaches the existing catalog parser without injecting filters`, () => {
    const rendered = html()
    const action = rendered.match(/<form[^>]*action="([^"]+)"/)?.[1]
    const name = rendered.match(/<input[^>]*type="search"[^>]*name="([^"]+)"/)?.[1]
    assert.ok(action && name)
    for (const query of ["  João Félix  ", "Paris Saint-Germain", "Côte d’Ivoire", "A&B + #? /", "x&minOverall=99", "", "   "]) {
      const destination: URL = new URL(decode(action), "https://example.invalid")
      destination.search = new URLSearchParams({ [name]: query }).toString()
      const parsed = parsePlayerCatalogParams(Object.fromEntries(destination.searchParams))
      assert.equal(destination.pathname, '/api/search/navigate')
      assert.equal(parsed.search, query.trim() || undefined)
      assert.equal(parsed.minOverall, undefined)
      assert.equal(parsed.page, 1)
    }
  })

  test(`${locale}: all four discovery shortcuts are crawlable links with preserved filters and localized text`, () => {
    const anchors = [...html().matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)]
    assert.equal(anchors.length, 4)
    const expected = [
      {membershipContext:'GAME',maxAge:23,minPotential:80,sort:'potential-desc'},
      {membershipContext:'GAME',clubState:'FREE_AGENT',sort:'overall-desc'},
      {membershipContext:'GAME',sort:'potential-desc'},
      {membershipContext:'GAME',clubState:'CLUB',minOverall:70,minValue:1,maxValue:10000000,sort:'value-asc'},
    ]
    const labels = locale === "pt"
      ? ['Jovens promessas','Agentes livres','Maiores potenciais','Contratações econômicas']
      : ['Young prospects','Free agents','Highest potential','Budget signings']
    anchors.forEach(([, href, label], index) => {
      const destination = new URL(decode(href), "https://example.invalid")
      assert.equal(destination.pathname, `/${locale}/jogadores`)
      const parsed = parsePlayerCatalogParams(Object.fromEntries(destination.searchParams))
      for (const [key, value] of Object.entries(expected[index])) assert.equal(parsed[key as keyof typeof parsed], value)
      assert.equal(parsed.page, 1)
      assert.equal(label, labels[index])
    })
  })
}
