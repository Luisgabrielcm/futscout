import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { parsePlayerCatalogParams } from "../../../lib/playerCatalogParams"

test("league options are selected without a typing field while club options remain searchable", () => {
  const Picker = loadCatalogModule<typeof import("../../../app/components/CatalogOptionPicker")>(
    "app/components/CatalogOptionPicker.tsx", { "./CatalogOptionPicker.module.css": { picker: "picker", list: "list", trigger: "trigger" } }).default
  const props = { name: "league", label: "Liga", placeholder: "Todas as ligas", locale: "pt" as const,
    context: "GAME" as const, value: "", onChange: () => {} }
  const league = renderToStaticMarkup(createElement(Picker, { ...props, kind: "leagues" }))
  const club = renderToStaticMarkup(createElement(Picker, { ...props, name: "currentClub", kind: "clubs" }))
  assert.match(league, /<button[^>]*role="combobox"[^>]*><span class="competitionName">Todas as ligas<\/span>/)
  assert.doesNotMatch(league, /<input role="combobox"/)
  assert.match(club, /<input role="combobox"[^>]*aria-autocomplete="list"/)
  assert.match(league, /<button[^>]*disabled=""[^>]*role="combobox"/)
  assert.match(club, /<input role="combobox"[^>]*disabled=""/)
})

test("JS-only mobile filters wait for hydration without disabling the native player search", () => {
  const Search = loadCatalogModule<typeof import("../../../app/components/PlayersSearch")>(
    "app/components/PlayersSearch.tsx", { "next/navigation": { useRouter: () => ({ push() {} }) } }).default
  for (const locale of ['pt', 'en'] as const) {
    const html = renderToStaticMarkup(createElement(Search, { locale, playerCount: 0 }))
    assert.match(html, /<button[^>]*catalogMobileFilters[^>]*disabled=""/)
    assert.doesNotMatch(html.match(/<input[^>]*id="player-search"[^>]*>/)![0], /disabled/)
    assert.doesNotMatch(html.match(/<button[^>]*type="submit"[^>]*>/)![0], /disabled/)
  }
})

test("every player table heading links to a validated descending catalogue sort", () => {
  const List = loadCatalogModule<typeof import("../../../app/components/CatalogPlayerList")>(
    "app/components/CatalogPlayerList.tsx", { "server-only": {} }).default
  const html = renderToStaticMarkup(createElement(List, { players: [], locale: "pt", applied: { membershipContext: "GAME" } }))
  const header = html.split("</thead>")[0]
  const sorts = ["name", "position", "age", "nationality", "club", "league", "overall", "potential", "value", "wage", "contract"]
  assert.equal((header.match(/<a /g) ?? []).length, sorts.length)
  for (const sort of sorts) {
    assert.match(header, new RegExp(`sort=${sort}-${sort === 'overall' ? 'asc' : 'desc'}`), sort)
    assert.equal(parsePlayerCatalogParams({ sort: `${sort}-desc` }).sort, `${sort}-desc`)
  }
})

test("text columns sort the full SQL candidate set before pagination", () => {
  const { potentialPageSql } = loadCatalogModule<typeof import("../../../lib/futscoutPotential/catalog")>(
    "lib/futscoutPotential/catalog.ts", {
      "../nativeFc27Profile.server": { nativePotentialIds: () => [], nativePotentialJson: () => [] },
      "../selectedEaCatalog.server": { selectedEaCatalog: () => null },
      "../economicData/catalog": { marketValueSql: { strings: ['p."marketValue"'], values: [] } },
      "../nationalitySearch": { nationalitySearchAliases: () => [] },
      "../../services/selectedGameStyles": { selectedGameStylePlayers: () => [] },
      "../realEconomicGameFallback": { gameMarketReferenceEur: () => null },
      "../indexedCatalogueRead": { indexedCatalogueReadsEnabled: () => false },
      "../prismaReadOnly": { readCatalogueQuery: (query: () => unknown) => query() },
    })
  for (const [sort, column] of [["nationality-desc", "nationality"], ["club-desc", "club"],
    ["league-desc", "league"], ["position-desc", "position"]] as const) {
    const q = potentialPageSql({ sort, page: 2, pageSize: 24 }, { publicSearch: true })
    assert.match(q.sql, new RegExp(`ORDER BY ${column} DESC`))
    assert.match(q.sql, /c\.name AS club,l\.name AS league/)
    assert.deepEqual(q.values.slice(-2), [24, 24])
  }
})
