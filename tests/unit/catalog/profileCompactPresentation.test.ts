import test from "node:test"
import assert from "node:assert/strict"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { jointFixture } from "../../fixtures/jointTransfer"
import { jointTransferViews } from "../../../lib/jointTransferContexts"
import type { PlayerRealLifeProfile } from "../../../types/playerRealLife"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
const { default: Header } = loadCatalogModule<typeof import("../../../app/components/PlayerRealLifeHeader")>("app/components/PlayerRealLifeHeader.tsx", {})
const base: PlayerRealLifeProfile = { id: "fixture", slug: "fixture", name: "Fixture player", imageUrl: null, nationality: null, eaCatalogClub: { slug: "game-only", name: "Game only" }, approvedCurrentClub: null }
for (const locale of ["pt", "en"] as const) {
  test(`compact Real header preserves loan facts and excludes Game/provenance (${locale})`, () => {
    const transferContexts = jointTransferViews(jointFixture(), "2026-11-16")
    const before = JSON.stringify(transferContexts)
    const html = renderToStaticMarkup(createElement(Header, { locale, player: { ...base, transferContexts } }))
    assert.match(html, /playerHeader gameProfileHeader playerRealLifeHeader/)
    assert.match(html, /playerHeaderPhoto/)
    assert.match(html, /Benfica/)
    assert.match(html, /Liga Portugal/)
    assert.match(html, /2026\/27/)
    assert.match(html, locale === "pt" ? /Emprestado pelo Manchester City/ : /On loan from Manchester City/)
    assert.match(html, locale === "pt" ? /Opção de compra/ : /Purchase option/)
    assert.doesNotMatch(html, /OVR|Potencial|Potential|Game only|example\.invalid|Fonte|Source|Evidência|Evidence|Consultado|Consulted|Snapshot|30\/06\/2027/)
    assert.equal(JSON.stringify(transferContexts), before)
  })
  test(`Real unknown never borrows a Game or stale approved club (${locale})`, () => {
    const views = jointTransferViews(jointFixture(), "2026-11-16")
    const real = { ...views.real!, clubState: "UNKNOWN" as const, playingClub: null, parentClub: null, loanParties: null, loanBadge: null, loanStatus: null, loanDates: null, purchase: null }
    const html = renderToStaticMarkup(createElement(Header, { locale, player: { ...base, transferContexts: { ...views, real }, approvedCurrentClub: { id: "stale", name: "Stale club", slug: "stale", imageUrl: null, league: { name: "Stale league", slug: "stale" } } } }))
    assert.doesNotMatch(html, /Stale|Game only|Benfica|Manchester/)
    assert.match(html, locale === "pt" ? /Clube não confirmado/ : /Club not confirmed/)
  })
  test(`legacy context renders only Real without provenance (${locale})`, () => {
    const context = jointFixture()
    const html = renderToStaticMarkup(createElement(Header, { locale, player: { ...base, clubContexts: context } }))
    assert.match(html, /Benfica/)
    assert.doesNotMatch(html, /Manchester City|FC27|https:|Fonte|Source|Consulta|Observed|Snapshot|OVR/)
  })
  test(`position scores, twelve slots and P/S markers remain intact (${locale})`, () => {
    const { default: Positions } = loadCatalogModule<typeof import("../../../app/components/PlayerPositions")>("app/components/PlayerPositions.tsx", {})
    const player = mapDatabasePlayer(catalogPlayer({ position: "MC", secondaryPositions: ["VOL"] }))
    const html = renderToStaticMarkup(createElement(Positions, { locale, player }))
    assert.equal((html.match(/data-position=/g) ?? []).length, 12)
    for (const position of ["MC", "VOL", "ZAG"]) assert.match(html, new RegExp(`data-position="${position}"`))
    assert.match(html, /pitchPositionMarker[^>]*>P</)
    assert.match(html, /pitchPositionMarker[^>]*>S</)
    assert.equal((html.match(/<strong>\d+<\/strong>/g) ?? []).length, 12)
  })
}

for (const locale of ["pt", "en"] as const) {
  test(`compact Real header retains pending loan, precise dates and conditions (${locale})`, () => {
    const views = jointTransferViews(jointFixture(), "2026-11-16")
    const real = { ...views.real!, loanBadge: null, loanStatus: "PENDING_VERIFICATION" as const,
      loanDates: { startsAt: "2026-08-01", endsAt: "2027-05-31", endSeason: "2026/27" },
      purchase: { ...views.real!.purchase!, kind: "CONDITIONAL_OBLIGATION" as const, condition: "Fixture condition" } }
    const html = renderToStaticMarkup(createElement(Header, { locale, player: { ...base, transferContexts: { ...views, real } } }))
    assert.match(html, locale === "pt" ? /Em análise/ : /Under review/)
    assert.match(html, /Manchester City/)
    assert.match(html, /01\/08\/2026/)
    assert.match(html, /31\/05\/2027/)
    assert.match(html, /Fixture condition/)
    assert.doesNotMatch(html, /Emprestado pelo|On loan from|Fonte|Source|https:/)
  })
  test(`approved Real club retains its own links and league (${locale})`, () => {
    const player = { ...base, approvedCurrentClub: { id: "real", name: "Real club", slug: "real-club", imageUrl: null, league: { name: "Real league", slug: "real-league" } } }
    const html = renderToStaticMarkup(createElement(Header, { locale, player }))
    assert.match(html, new RegExp(`/${locale}/clubes/real-club`))
    assert.match(html, new RegExp(`/${locale}/ligas/real-league`))
    assert.doesNotMatch(html, /Game only|OVR|Potential|Potencial/)
  })
}

