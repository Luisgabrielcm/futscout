import { projectLoanMembership } from "../../../lib/jointTransferLoanSync"
import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import * as positions from "../../../lib/playerProfilePositions"
import { formatCurrency, formatCompactCurrency } from "../../../utils/formatCurrency"
import { getOverallDifference } from "../../../utils/getOverallDifference"

const { default: Header } = loadCatalogModule<typeof import("../../../app/components/PlayerHeader")>(
  "app/components/PlayerHeader.tsx", {
    "./PlayerImage": ({ alt }: { alt: string }) => createElement("span", null, alt),
    "./CountryFlag": ({ country }: { country: string }) => createElement("span", null, country),
    "../../lib/playerProfilePositions": positions,
    "../../utils/formatCurrency": { formatCurrency },
    "../../utils/getOverallDifference": { getOverallDifference },
  },
)
const { default: QuickProfile } = loadCatalogModule<typeof import("../../../app/components/PlayerQuickProfile")>(
  "app/components/PlayerQuickProfile.tsx", {},
)
const { default: PositionMap } = loadCatalogModule<typeof import("../../../app/components/PlayerPositions")>(
  "app/components/PlayerPositions.tsx", {},
)

const { default: GameTeams } = loadCatalogModule<typeof import("../../../app/components/PlayerGameTeams")>("app/components/PlayerGameTeams.tsx", {})

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: economic definition list preserves values, zero and missing without source labels`, () => {
    const labels = locale === "pt"
      ? ["Valor de mercado", "Salário semanal", "Contrato até", "Cláusula de rescisão"]
      : ["Market value", "Weekly salary", "Contract until", "Release clause"]
    for (const value of [220000000, 130000000, 200000000, 150000000, 0, null]) {
      const player = { ...mapDatabasePlayer(catalogPlayer()), marketValue: value,
        marketCurrency: "EUR", economicMarketValue: { provider: "LIVE_FOOTBALL", observedAt: "2026-10-08T00:00:00Z" } }
      const before = JSON.stringify(player)
      const html = renderToStaticMarkup(createElement(Header, { locale, player, valueContext: "career-mode" }))
      const lists = html.match(/<dl class="careerFields economicSummary"[\s\S]*?<\/dl>/g) ?? []
      assert.equal(lists.length, 1)
      const list = lists[0]
      assert.match(list, /aria-label="(Dados econômicos|Economic data)"/)
      assert.deepEqual([...list.matchAll(/<dt class="economicLabel">(.*?)<\/dt>/g)].map(m => m[1]), labels)
      const values = [...list.matchAll(/<dd[^>]*>(.*?)<\/dd>/g)].map(m => m[1])
      const expected = renderToStaticMarkup(createElement("span", null, value === null ? "—" : formatCompactCurrency(value, locale))).replace(/^<span>|<\/span>$/g, "")
      assert.deepEqual(values, [expected, "—", "—", "—"])
      assert.doesNotMatch(list, /LIVE_FOOTBALL|FutScout|estimated|estimad|observedAt|2026-10-08/i)
      assert.equal(JSON.stringify(player), before)
    }
  })
}

test("positions keep primary first and stable unique secondary/legacy values without mutating input", () => {
  const player = mapDatabasePlayer(catalogPlayer())
  player.position = "ATA"
  player.secondaryPositions = ["PE", "ATA", "PD", "PE"]
  player.secondaryPosition = "MEI"
  assert.deepEqual(positions.getPlayerProfilePositions(player), ["ATA", "PE", "PD", "MEI"])
  assert.deepEqual(player.secondaryPositions, ["PE", "ATA", "PD", "PE"])
})

test("no secondary position means exactly one primary badge", () => {
  const player = mapDatabasePlayer(catalogPlayer({ secondaryPosition: null, secondaryPositions: [] }))
  assert.deepEqual(positions.getPlayerProfilePositions(player), [player.position])
  const html = renderToStaticMarkup(createElement(Header, { player }))
  assert.equal((html.match(/title="Posição principal"/g) ?? []).length, 1)
  assert.doesNotMatch(html, /title="Posição secundária"/)
})

test("header and map highlight only the highest-scoring registered secondary", () => {
  const player = mapDatabasePlayer(catalogPlayer({ position: "MC", secondaryPosition: "VOL", secondaryPositions: ["VOL", "MEI", "MC"] }))
  assert.equal(positions.getBestProfileSecondary(player), "MEI")
  const html = renderToStaticMarkup(createElement(Header, { player }))
  assert.equal((html.match(/title="Posição secundária"/g) ?? []).length, 1)
  assert.ok(html.indexOf("playerPositionPrimary") < html.indexOf("playerPositionSecondary"))
  assert.ok(html.indexOf(">MEI</a>") >= 0 && html.indexOf(">MEI</a>") > html.indexOf("<h1>"))
  for (const locale of ["pt", "en"] as const) {
    const pitch = renderToStaticMarkup(createElement(PositionMap, { locale, player }))
    assert.equal((pitch.match(/data-position-type="secondary"/g) ?? []).length, 1)
    assert.match(pitch, /data-position="MEI" data-position-type="secondary"/)
    for (const position of ["SA", "ME", "MD"]) {
      assert.match(pitch, new RegExp(`data-position="${position}"[^>]*><span class="positionText" data-position-family="${position === 'SA' ? 'attack' : 'midfield'}">[^<]+</span><strong>\\d+</strong>`))
    }
    const none = { ...player, secondaryPosition: undefined, secondaryPositions: [] }
    assert.doesNotMatch(renderToStaticMarkup(createElement(PositionMap, { locale, player: none })), /data-position-type="secondary"/)
  }
  assert.deepEqual(player.secondaryPositions, ["VOL", "MEI", "MC"])
})

test("header keeps EA overall primary and renders only supplied league text without a guessed logo", () => {
  const player = mapDatabasePlayer(catalogPlayer({ officialOverall: 85, dynamicOverall: 88,
    club: { name: "Clube Teste", imageUrl: null, league: { name: "Liga Teste" } } }))
  const html = renderToStaticMarkup(createElement(Header, { player }))
  assert.match(html, /OVR EA/)
  assert.match(html, /class="playerHeaderStatMain">85</)
  assert.doesNotMatch(html, /OVR FutScout: 88|Potencial máximo|\+3/)
  assert.doesNotMatch(html, /Liga Teste/)
  const teams = renderToStaticMarkup(createElement(GameTeams, { locale: "pt", player }))
  assert.match(teams, /Liga Teste/)
  assert.match(teams, /brandAssetFallback-league/)
  assert.doesNotMatch(teams, /<img/)
  const absent = renderToStaticMarkup(createElement(GameTeams, { locale: "pt", player: { ...player, league: null } }))
  assert.doesNotMatch(absent, /Liga Teste/)
})

test("quick profile retains six factual fields without repeating header positions", () => {
  const html = renderToStaticMarkup(createElement(QuickProfile, { player: mapDatabasePlayer(catalogPlayer()) }))
  for (const label of ["Idade", "Altura", "Pé preferido", "Fintas", "Perna ruim", "Nascimento"]) assert.ok(html.includes(label))
  assert.equal((html.match(/<dt>/g) ?? []).length, 6)
  assert.doesNotMatch(html, /POSIÇÃO|POSIÇÕES/)
})

test("Game keeps citizenship in the header and leaves the unconfirmed national shirt blank", () => {
  const player = mapDatabasePlayer(catalogPlayer({ nationality: "Egypt" }))
  const html = renderToStaticMarkup(createElement(GameTeams, { locale: "pt", player }))
  const header = renderToStaticMarkup(createElement(Header, { locale: "pt", player }))
  assert.match(header, /Egito/)
  assert.doesNotMatch(html, /<h3>Nacionalidade<\/h3>|CAF/)
  assert.doesNotMatch(html, /<h4>Seleção<\/h4>/)
  for (const [name, confederation] of [["Egypt", "CAF"], ["France", "UEFA"]]) {
    const game = projectLoanMembership({ membership: { eaId: "1", context: "GAME", state: "UNKNOWN", club: null, nationalTeams: [{ eaTeamId: "1", name }] }, loan: null, asOf: "2026-12-10" })
    const teams = renderToStaticMarkup(createElement(GameTeams, { locale: "en", player: { ...player, transferContexts: { game, real: null } } }))
    assert.match(teams, new RegExp('class="teamCompetitionValue">' + confederation + '<'))
    assert.match(teams, /<dt>Shirt<\/dt><dd>—<\/dd>/)
    assert.match(teams, /<h4>National team<\/h4>/)
    assert.match(teams, /<dt>Position<\/dt><dd><span class="positionText" data-position-family="midfield">CM<\/span><\/dd>/)
  }
})

test("Game kit and position render independently from the exact roster and team", () => {
  const player = mapDatabasePlayer(catalogPlayer())
  const snapshot = {
    version: "1199",
    contentHash: "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864",
    effectiveAt: null,
  }
  for (const [eaId, clubId, clubName, nationalId, nationalName, expected] of [
    ["209331", "436", "Trabzonspor", "111130", "Egypt", ["MD", "RM", "MEI", "CAM"]],
    ["231747", "243", "Real Madrid", "1335", "France", ["ATA", "ST", "ATA", "ST"]],
  ] as const) {
    const club: { id: string; eaId: string; name: string } = { id: "club", eaId: clubId, name: clubName }
    const game = projectLoanMembership({
      membership: { eaId, context: "GAME", state: "CLUB", club, nationalTeams: [{ eaTeamId: nationalId, name: nationalName }] },
      loan: null, asOf: "2026-12-10",
    })
    game.evidence = { snapshot, url: "https://eafc27.content.easports.com", contentHash: snapshot.contentHash, evidenceDate: null, consultedAt: "2026-11-27" }
    for (const [i, locale] of (["pt", "en"] as const).entries()) {
      const markup = (context: typeof game) => renderToStaticMarkup(createElement(GameTeams, {
        locale, player: { ...player, transferContexts: { game: context, real: null } },
      }))
      const fields = (html: string) => [...html.matchAll(/<dl class="gameTeamFields teamPairedFields">[\s\S]*?<\/dl>/g)]
        .map(([group]) => [...group.matchAll(/<dd>(.*?)<\/dd>/g)].map(value => value[1].replace(/<[^>]+>/g, '')))
      assert.match(markup(game), /class="positionText" data-position-family="(?:attack|midfield|defense|goalkeeper)"/)
      assert.deepEqual(fields(markup(game)), [["10", expected[i]], ["10", expected[i + 2]]])
      const otherClub = { ...club, eaId: "999" }
      const primary = i === 0 ? "MC" : "CM"
      assert.deepEqual(fields(markup({ ...game, playingClub: otherClub })), [["—", primary], ["10", expected[i + 2]]])
      assert.deepEqual(fields(markup({ ...game, nationalTeams: [{ eaTeamId: "999", name: nationalName }] })), [["10", expected[i]], ["—", primary]])
      assert.deepEqual(fields(markup({ ...game, evidence: { ...game.evidence, snapshot: { ...snapshot, version: "1200" } } })), [["—", primary], ["—", primary]])
      assert.deepEqual(fields(markup({ ...game, eaId: "1" })), [["—", primary], ["—", primary]])
      assert.deepEqual(fields(markup({ ...game, evidence: { ...game.evidence, snapshot: { ...snapshot, contentHash: "0".repeat(64) } } })), [["—", primary], ["—", primary]])
      assert.deepEqual(fields(markup({ ...game, displayContext: "FUTSCOUT_PROJECTED" })), [["—", primary], ["—", primary]])
    }
  }
})
