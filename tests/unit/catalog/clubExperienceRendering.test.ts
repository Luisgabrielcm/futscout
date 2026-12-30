import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { clubComponents } from "../../helpers/clubExperienceFixture"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { Image, Flag } from "../../helpers/clubExperienceFixture"
import * as positions from "../../../lib/playerProfilePositions"
import * as styles from "../../../lib/playStyleAssets"
import { formatCurrency, formatCompactCurrency } from "../../../utils/formatCurrency"
import { getOverallDifference } from "../../../utils/getOverallDifference"
import type { PlayerPlayStyle } from "../../../types/player"
import { fc27ClubGameData } from "../../../lib/fc27ClubGameData"

const { default: Header } = loadCatalogModule<typeof import("../../../app/components/PlayerHeader")>("app/components/PlayerHeader.tsx", {
  "./PlayerImage": Image, "./CountryFlag": Flag, "../../lib/playerProfilePositions": positions,
  "../../utils/formatCurrency": { formatCurrency }, "../../utils/getOverallDifference": { getOverallDifference },
})
const { default: PlayStyles } = loadCatalogModule<typeof import("../../../app/components/PlayerPlayStyles")>("app/components/PlayerPlayStyles.tsx", { "../../lib/playStyleAssets": styles, "./PlayStyleIcon": ({ playStyle, locale }: { playStyle: PlayerPlayStyle; locale?: "pt" | "en" }) => { const visual = styles.getPlayStyleVisual(playStyle, locale); return visual.iconSrc ? createElement("img", { src: visual.iconSrc, alt: visual.displayName }) : null } })

const { default: GameTeams } = loadCatalogModule<typeof import("../../../app/components/PlayerGameTeams")>("app/components/PlayerGameTeams.tsx", {})

for (const locale of ['pt', 'en'] as const) test(`${locale}: full overview uses shared cards below the pitch with no pagination or duplicate reserves`, () => {
  const players = Array.from({ length: 38 }, (_, i) => {
    const card = mapDatabasePlayer(catalogPlayer({ id: 'roster-' + i, slug: 'roster-' + i,
      name: 'Roster ' + i, position: i === 0 ? 'GOL' : 'MC', potential: i === 37 ? 0 : null }))
    card.transferContext = 'REAL'
    return { ...card, secondaryPosition: card.secondaryPosition ?? null, imageUrl: null,
      officialOverall: card.baseOverall, card }
  })
  const html = renderToStaticMarkup(createElement(clubComponents.ClubPitch, { locale,
    players: [...players, players[37]], catalog: 'membershipContext=REAL&economicContext=REAL' }))
  assert.equal((html.match(/data-roster-player=/g) ?? []).length, 38)
  assert.equal((html.match(/class="playerCard"/g) ?? []).length, 38)
  assert.ok(html.indexOf('clubFieldPanel') < html.indexOf('clubAllPlayers'))
  assert.ok(html.includes('data-roster-count="38"'))
  assert.ok(html.includes('/jogadores/roster-37/vida-real'))
  assert.doesNotMatch(html, /clubOverviewAside|squadPositionCard/)
})

for (const locale of ['pt', 'en'] as const) test(`${locale}: official stars have an accessible score while currency retains locale; explanation is an accessible disclosure`, () => {
  const html = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, eaTeamId: '278',
    rating: { overall: 72.1, goalkeeper: null, rated: 20, total: 29 } }))
  assert.match(html, /aria-label="(?:Estrelas Game|Game stars): 4\/5"/)
  assert.doesNotMatch(html,/72[,.]1|Rating FutScout|FutScout rating/)
  assert.match(html, locale === 'pt' ? /€ 12,5M/ : /€ 12\.5M/)
  assert.match(html, /<details class="clubGameInfo"><summary aria-label=/)
  assert.doesNotMatch(html, /<details[^>]*open|Estrelas FC27 · base|FC27 stars · base/)
})

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: profile sections link only persisted club/league slugs and real contextual values`, () => {
    const player = mapDatabasePlayer(catalogPlayer({ nationality: "Spain", potential: 94, club: { name: "Not the slug", slug: "real-club", imageUrl: null, league: { name: "League", slug: "real-league" } } }))
    const html = renderToStaticMarkup(createElement(Header, { locale, player })) + renderToStaticMarkup(createElement(GameTeams, { locale, player }))
    for (const suffix of ["clubes/real-club", "ligas/real-league", "jogadores?minOverall=80", "jogadores?minPotential=94", "jogadores?position=MC"]) assert.ok(html.includes(`href="/${locale}/${suffix}"`))
    const missing = mapDatabasePlayer(catalogPlayer())
    const absent = renderToStaticMarkup(createElement(Header, { locale, player: missing })) + renderToStaticMarkup(createElement(GameTeams, { locale, player: missing }))
    assert.doesNotMatch(absent, /href=""|minPotential=|\/clubes\/|\/ligas\/|\/selecoes\//)
  })
  test(`${locale}: Plus filter follows persisted level, never an inferred name suffix`, () => {
    const player = mapDatabasePlayer(catalogPlayer())
    player.playStyles = [{ id: "tiki-taka", name: "Tiki Taka+", level: "normal" }]
    const normal = renderToStaticMarkup(createElement(PlayStyles, { locale, player }))
    assert.match(normal, /playStyle=tiki-taka/)
    assert.doesNotMatch(normal, /playStyleLevel/)
    player.playStyles[0].level = "plus"
    assert.match(renderToStaticMarkup(createElement(PlayStyles, { locale, player })), /playStyle=tiki-taka&amp;playStyleLevel=plus/)
  })
  test(`${locale}: partial roster stays visible in panel without fabricating an XI`, () => {
    const players = ["MC", "GOL", "ATA"].map((position, i) => ({ id: String(i), slug: "fixture-" + i, name: "Fixture " + i, position, officialOverall: 80, secondaryPosition: null, secondaryPositions: [], potential: null, marketValue: null, imageUrl: i ? null : "https://example.test/player-portraits/1.png" }))
    const html = renderToStaticMarkup(createElement(clubComponents.ClubPitch, { locale, players }))
    for (const p of players) assert.equal((html.match(new RegExp(`href="/${locale}/jogadores/${p.slug}"`, "g")) ?? []).length, 1)
    assert.match(html, /player-portraits\/1.png/)
    assert.doesNotMatch(html, locale === "pt" ? /Seleção visual baseada em posição e OVR/ : /Visual selection based on registered player positions/)
    assert.doesNotMatch(html, /player-shields|class="clubPitchPlayer"/)
    let anchorDepth = 0
    for (const tag of html.matchAll(/<\/?a(?:\s[^>]*|)>/g)) {
      anchorDepth += tag[0].startsWith("</") ? -1 : 1
      assert.ok(anchorDepth >= 0 && anchorDepth <= 1, "anchors must not nest")
    }
    assert.equal(anchorDepth, 0)
  })
  test(`${locale}: rich squad preserves missing/zero data and contextual destinations`, () => {
    const player = mapDatabasePlayer(catalogPlayer({ nationality: "Spain", potential: 0, marketValue: BigInt(0), club: { name: "Club", slug: "persisted-club", imageUrl: null, league: { name: "League", slug: "persisted-league" } } }))
    const html = renderToStaticMarkup(createElement(clubComponents.SquadList, { locale, players: [player] }))
    assert.match(html, new RegExp(`href="/${locale}/clubes/persisted-club\\?tab=squad`))
    assert.match(html, new RegExp(`href="/${locale}/selecoes/es\\?economicContext=GAME&amp;membershipContext=GAME"`))
    assert.match(html, /<strong>0<\/strong>/)
    assert.match(html, /<strong(?:\s[^>]*)?>—<\/strong>/)
    assert.equal(player.club?.slug, "persisted-club")
    assert.equal(player.leagueSlug, "persisted-league")
  })
  test(`${locale}: missing official stars and budget stay unavailable without a FutScout rating`, () => {
    const html = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, rating: { overall: null, goalkeeper: 80, rated: 1, total: 2 } }))
    assert.match(html, /GAME indicators|Indicadores GAME/)
    assert.doesNotMatch(html,/Rating FutScout|FutScout rating/)
    assert.match(html, /<strong(?:\s[^>]*)?>—<\/strong>/)
    assert.doesNotMatch(html, /Goleiros · média EA|Goalkeepers · EA average|<strong>80[,.]0<\/strong>/)
    assert.doesNotMatch(html, /1\/2|Jogadores com OVR válido|Players with valid OVR/)
  })
  test(`${locale}: club stars and starting budget replace the FutScout rating`, () => {
    const html = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, eaTeamId: "22", rating: { overall: 66.6, goalkeeper: 80, rated: 20, total: 24 } }))
    assert.doesNotMatch(html, /66[,.]6|Rating FutScout|FutScout rating/)
    assert.match(html, /aria-label="(?:Estrelas Game|Game stars): 4\.5\/5"/)
    assert.match(html, locale === "pt" ? /€ 61,6M/ : /€ 61\.6M/)
    assert.doesNotMatch(html, /Goleiros · média EA|Goalkeepers · EA average|80[,.]0/)
    const scDelhi = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, eaTeamId: "132681", rating: { overall: null, goalkeeper: null, rated: 0, total: 0 } }))
    assert.match(scDelhi, /0[,.]5/)
    assert.match(scDelhi, /€ 363K/)
    // United Tigers (132681) now has a published budget; retain a genuinely unavailable-budget fixture.
    assert.deepEqual(fc27ClubGameData("132727"), { stars: 0.5, budgetEur: null })
    const missing = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, eaTeamId: "132727", rating: { overall: null, goalkeeper: null, rated: 0, total: 0 } }))
    assert.match(missing, /0[,.]5/)
    assert.doesNotMatch(missing, /€ [0-9]/)
    const real = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, eaTeamId: null, rating: { overall: 66.6, goalkeeper: null, rated: 1, total: 1 } }))
    assert.match(real, /GAME/)
    assert.doesNotMatch(real, /€ [0-9]/)
  })
}

for (const locale of ["pt", "en"] as const) {
  test(locale + ": shared squad cards preserve DTO economics, positions, shirt and Game/Real destinations", () => {
    for (const context of ["GAME", "REAL"] as const) {
      const player = mapDatabasePlayer(catalogPlayer({ nationality: "France", potential: 88,
        imageUrl: "https://example.test/player-portraits/context.png", secondaryPositions: ["VOL", "MEI"],
        club: { name: "Verified club", slug: "verified-club", imageUrl: null, league: { name: "League", slug: "league" } } }))
      player.transferContext = context
      player.clubShirtNumber = context === "GAME" ? 9 : 12
      player.marketValue = context === "GAME" ? 1234000 : 7654000
      player.gameMarketReference = { value: "€ 99M", source: "fixture Game reference" }
      player.careerEconomicCells = { salary: { value: locale === "pt" ? "£ 95.000/semana" : "£ 95,000/week", source: "fixture " + context }, contract: null, clause: null }
      const before = JSON.stringify(player)
      const catalog = "membershipContext=" + context + "&economicContext=" + context + "&search=fixture&page=2&sort=age-asc"
      const html = renderToStaticMarkup(createElement(clubComponents.SquadList, { locale, players: [player], catalog }))
      assert.match(html, /class="playersPageGrid"/)
      assert.match(html, /aria-pressed="false"[^>]*><span class="dsButtonContent">(?:Lista|List)<\/span><\/button>/)
      assert.equal((html.match(/class="playerCard"/g) ?? []).length, 1)
      assert.ok(html.includes("Verified club"))
      assert.ok(html.includes("#" + player.clubShirtNumber))
      assert.ok(html.includes("player-portraits/context.png"))
      assert.ok(html.includes("<strong>88</strong>"))
      assert.ok(html.includes(formatCompactCurrency(player.marketValue, locale)))
      assert.ok(html.includes(formatCompactCurrency(locale === "pt" ? "£ 95.000" : "£ 95,000", locale)))
      assert.doesNotMatch(html, /99M|fixture Game reference|fixture REAL|fixture GAME/)
      assert.ok(html.includes(context === "REAL" ? "/jogadores/fixture-player/vida-real" : "/jogadores/fixture-player?"))
      assert.ok(html.includes("search%3Dfixture"))
      for (const position of ["MC", "VOL", "MEI"]) assert.ok(html.includes("position=" + position))
      assert.ok(html.includes("membershipContext=" + context))
      assert.equal(JSON.stringify(player), before)
      if (context === "REAL") {
        const absent = { ...player, marketValue: null, salary: null, wage: undefined,
          careerEconomicCells: { salary: null, contract: null, clause: null } }
        const empty = renderToStaticMarkup(createElement(clubComponents.SquadList, { locale, players: [absent], catalog }))
        assert.doesNotMatch(empty, /99M/)
        assert.ok((empty.match(/<strong[^>]*>—<\/strong>/g) ?? []).length >= 2)
        assert.ok(empty.includes("/jogadores/fixture-player/vida-real"))
      }
    }
  })
}
