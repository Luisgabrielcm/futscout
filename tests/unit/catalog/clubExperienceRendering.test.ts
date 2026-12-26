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
import { formatCurrency } from "../../../utils/formatCurrency"
import { getOverallDifference } from "../../../utils/getOverallDifference"
import type { PlayerPlayStyle } from "../../../types/player"

const { default: Header } = loadCatalogModule<typeof import("../../../app/components/PlayerHeader")>("app/components/PlayerHeader.tsx", {
  "./PlayerImage": Image, "./CountryFlag": Flag, "../../lib/playerProfilePositions": positions,
  "../../utils/formatCurrency": { formatCurrency }, "../../utils/getOverallDifference": { getOverallDifference },
})
const { default: PlayStyles } = loadCatalogModule<typeof import("../../../app/components/PlayerPlayStyles")>("app/components/PlayerPlayStyles.tsx", { "../../lib/playStyleAssets": styles, "./PlayStyleIcon": ({ playStyle, locale }: { playStyle: PlayerPlayStyle; locale?: "pt" | "en" }) => { const visual = styles.getPlayStyleVisual(playStyle, locale); return visual.iconSrc ? createElement("img", { src: visual.iconSrc, alt: visual.displayName }) : null } })

const { default: GameTeams } = loadCatalogModule<typeof import("../../../app/components/PlayerGameTeams")>("app/components/PlayerGameTeams.tsx", {})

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
    assert.match(html, /<strong>—<\/strong>/)
    assert.equal(player.club?.slug, "persisted-club")
    assert.equal(player.leagueSlug, "persisted-league")
  })
  test(`${locale}: rating presents the published fields without fabricating an unavailable overall`, () => {
    const html = renderToStaticMarkup(createElement(clubComponents.ClubRatingPanel, { locale, rating: { overall: null, goalkeeper: 80, rated: 1, total: 2 } }))
    assert.match(html, /FutScout/)
    assert.match(html, locale === "pt" ? /<strong>80,0<\/strong>/ : /<strong>80\.0<\/strong>/)
    assert.match(html, /<strong>—<\/strong>/)
    assert.doesNotMatch(html, /1\/2|Jogadores com OVR válido|Players with valid OVR/)
  })
}
