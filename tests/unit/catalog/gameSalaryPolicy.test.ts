import assert from "node:assert/strict"
import test from "node:test"
import { createElement, Fragment } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { confirmedEconomicFreeAgent, zeroGameSalary, publicContractUntil } from "../../../lib/publicEconomicOverlay"
import { jointTransferViews } from "../../../lib/jointTransferContexts"
import { jointFixture, jointEnvironment } from "../../fixtures/jointTransfer"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { formatCurrency } from "../../../utils/formatCurrency"
import type { PublishedWage } from "../../../lib/wagePublication"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as catalogOrder from "../../../lib/playerCatalogOrder"
import * as playerSelections from "../../../lib/playerSelections"
import * as comparison from "../../../lib/playerComparison"
import { jointCatalogFilter } from "../../../lib/jointTransferCatalog"

const base = jointTransferViews(jointFixture(), "2026-12-01")
const player = mapDatabasePlayer(catalogPlayer({ marketValue: BigInt(765432) }))
const wage: PublishedWage = { playerId: player.id, weeklyEur: 123456, kind: "MANUAL", source: "FutScout", period: null,
  confidence: "LOW", contractVerified: false, classification: { taxType: "GROSS", composition: "BASE", method: "MANUAL_ENTRY" } }
const economic = { contract: { until: "2031", precision: "YEAR" as const } }
const dependencies = { "../../utils/formatCurrency": { formatCurrency }, "../../utils/getOverallDifference": { getOverallDifference: () => null }, "./PlayerActions": () => null }
const { default: Header } = loadCatalogModule<typeof import("../../../app/components/PlayerHeader")>("app/components/PlayerHeader.tsx", dependencies)
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>("app/components/PlayerCard.tsx", dependencies)
const { default: Summary } = loadCatalogModule<typeof import('../../../app/components/ComparisonPlayerSummary')>('app/components/ComparisonPlayerSummary.tsx', {})

const { default: GameTeams } = loadCatalogModule<typeof import("../../../app/components/PlayerGameTeams")>("app/components/PlayerGameTeams.tsx", {})

for (const state of ["FREE_AGENT", "NOT_IN_SQUAD", "RETIRED"] as const) test(`${state}: zero GAME salary even when an older snapshot retained economics`, () => {
  const transferContexts = { ...base, gameEconomicsZero: false, game: { ...base.game!, clubState: state, playingClub: null }, real: null }
  assert.equal(zeroGameSalary({ transferContexts }), true)
  assert.equal(zeroGameSalary({ transferContexts }, "REAL"), false)
})

test("retirement zeros GAME salary while preserving stored REAL remuneration and contracts", () => {
  const selected = { ...player, transferContexts: { ...base, gameEconomicsZero: false, real: { ...base.real!, clubState: "RETIRED" as const, playingClub: null } } }
  const before = structuredClone({ selected, wage, economic })
  const html = renderToStaticMarkup(createElement(Header, { player: selected, locale: "pt", wage, economicOverlay: economic }))
  assert.match(html, /data-game-salary="zeroed"/)
  assert.match(html, /€ 0/)
  assert.doesNotMatch(html, /123[.,]456/)
  assert.match(html, /2031/)
  assert.match(html, /765[.,]4K/)
  assert.deepEqual({ selected, wage, economic }, before)
  assert.equal(publicContractUntil(economic, "pt"), "2031")
})

test("cards keep REAL salary and club label; GAME zero never rewrites membership", () => {
  const transferContexts = { ...base, gameEconomicsZero: false, game: { ...base.game!, clubState: "NOT_IN_SQUAD" as const, playingClub: null } }
  for (const transferContext of ["GAME", "REAL"] as const) {
    const html = renderToStaticMarkup(createElement(Card, { ...player, club: "Original club", transferContexts, transferContext, wage }))
    if (transferContext === "GAME") { assert.match(html, /data-game-salary="zeroed"/); assert.doesNotMatch(html, /123[.,]456/) }
    else { assert.doesNotMatch(html, /data-game-salary="zeroed"/); assert.match(html, /€ 123[.,]5K/) }
  }
})

test("missing information and ordinary club membership are never inferred to mean zero", () => {
  assert.equal(zeroGameSalary({}), false)
  assert.equal(zeroGameSalary({ transferContexts: { ...base, gameEconomicsZero: false } }), false)
  assert.equal(zeroGameSalary({ transferContexts: { ...base, gameEconomicsZero: false, game: { ...base.game!, clubState: "UNKNOWN" } } }), false)
})

test("REAL free agency leaves GAME club economics intact", () => {
  const selected = { transferContexts: { ...base, gameEconomicsZero: false,
    real: { ...base.real!, clubState: "FREE_AGENT" as const, playingClub: null } } }
  assert.equal(zeroGameSalary(selected), false)
  assert.equal(confirmedEconomicFreeAgent(selected, "REAL"), true)
})

test("the salary-only DTO flag is true-only and cannot zero REAL remuneration", () => {
  assert.equal(zeroGameSalary({ gameSalaryZero: true }), true)
  assert.equal(zeroGameSalary({ gameSalaryZero: true }, "REAL"), false)
  assert.equal(zeroGameSalary({ gameSalaryZero: false }), false)
  assert.equal(zeroGameSalary({ gameSalaryZero: false, transferContexts: { ...base, game: null,
    real: { ...base.real!, clubState: "FREE_AGENT", playingClub: null } } }), false)
})

for (const state of ["RETIRED"] as const) test(`REAL-only ${state}: services retain legacy GAME club and carry salary zero through cards, profile and comparison`, async () => {
  const payload = jointFixture(), views = { ...base, game: null,
    real: { ...base.real!, clubState: state, playingClub: null } }
  const row = catalogPlayer({ externalId: payload.eaPlayerId, club: { id: "legacy-club", name: "Legacy GAME club", imageUrl: null,
    league: { id: "legacy-league", name: "Legacy league", slug: "legacy-league" } } })
  const before = structuredClone(row)
  const selections = new Map([[payload.eaPlayerId, { payload, views }]])
  const deps = {
    "server-only": {}, "../lib/prisma": { prisma: { player: {
      count: async () => 1, findMany: async () => [row], findFirst: async () => row, findUnique: async () => row,
    } } }, "../mappers/mapDatabasePlayer": mapper, "../lib/playerCatalogOrder": catalogOrder,
    "../lib/playerSelections": playerSelections,
    "../lib/jointTransferCatalog": { jointCatalogFilter },
    "./jointTransferRead.server": { readJointTransferSelections: async () => selections,
      applyJointPlayerPresentation: () => { throw Error("GAME_NULL_MUST_NOT_CHANGE_CLUB_PRESENTATION") } },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
    "./adminEconomic.server": { readManualEconomics: async () => new Map(), manualWage: () => wage },
  }
  const globals = { process: { env: jointEnvironment([payload], ["REAL"]) } }
  const catalog = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", deps, globals)
  const result = (await catalog.getPlayers()).players[0]
  assert.equal(result.gameSalaryZero, true)
  assert.equal(result.transferContexts, undefined)
  assert.equal(result.club?.name, "Legacy GAME club")
  assert.equal(result.wage?.weeklyEur, 123456)
  const card = renderToStaticMarkup(createElement(Card, { ...result, club: result.club?.name ?? null }))
  assert.match(card, /Legacy GAME club/); assert.match(card, /data-game-salary="zeroed"/); assert.doesNotMatch(card, /123[.,]456/)
  const profile = await catalog.getPlayerBySlug(row.slug)
  assert.equal(profile?.status, "ready")
  if (profile?.status !== "ready") throw Error("EXPECTED_READY_PROFILE")
  assert.equal(profile.player.gameSalaryZero, true)
  assert.equal(profile.player.transferContexts, undefined)
  const header = renderToStaticMarkup(createElement(Header, { player: profile.player, wage })) + renderToStaticMarkup(createElement(GameTeams, { locale: "pt", player: profile.player }))
  assert.match(header, /Legacy GAME club/); assert.match(header, /data-game-salary="zeroed"/); assert.doesNotMatch(header, /123[.,]456/)
  const selectedService = loadCatalogModule<typeof import("../../../services/playerSelectionService")>("services/playerSelectionService.ts", deps, globals)
  for (const limit of [2, playerSelections.FAVORITES_LIMIT] as const) {
    const selected = (await selectedService.getSelectedPlayers([row.slug], limit))[0]
    assert.equal(selected.gameSalaryZero, true)
    assert.equal(selected.transferContexts, undefined)
    assert.equal(selected.club, "Legacy GAME club")
    const selectedCard = renderToStaticMarkup(createElement(Card, selected))
    assert.match(selectedCard, /Legacy GAME club/); assert.match(selectedCard, /data-game-salary="zeroed"/); assert.doesNotMatch(selectedCard, /123[.,]456/)
    const { default: Comparison } = loadCatalogModule<typeof import("../../../app/components/PlayerComparison")>("app/components/PlayerComparison.tsx", {
      ...dependencies, "../../lib/playerComparison": comparison,
    })
    const control = { ...selected, id: 'control', slug: 'control', wage: undefined, gameSalaryZero: undefined }
    const compared = renderToStaticMarkup(createElement(Fragment, null,
      createElement(Summary, { player: selected, locale: 'pt', context: 'GAME' }),
      createElement(Summary, { player: control, locale: 'pt', context: 'GAME' }),
      createElement(Comparison, { players: [selected, control] })))
    assert.match(compared, /Legacy GAME club/); assert.match(compared, /data-indicator="salary"[^>]*><td class="economicValue">€(?: |\u00a0)0<\/td><th scope="row">Salário semanal<\/th>/); assert.doesNotMatch(compared, /123[.,]456|€(?: |\u00a0)123[,.]5K/)
  }
  assert.deepEqual(row, before)
})

test("native GAME free agency overrides older economics and preserves independently confirmed REAL club", () => {
  const selected = { ...player, gameRosterMembership: "NG_FA" as const, transferContexts: base }
  const html = renderToStaticMarkup(createElement(Header, { player: selected, locale: "pt", wage, economicOverlay: economic }))
  assert.match(html, /data-game-economics="free-agent-zeroed"/)
  assert.match(html, /Sem contrato de clube/)
  assert.doesNotMatch(html, /123[.,]456|765[.,]432|2031/)
  assert.equal(confirmedEconomicFreeAgent(selected, "REAL"), false)
  assert.equal(confirmedEconomicFreeAgent({ ...selected, gameRosterMembership: "CLUB" }, "GAME"), false)
  const card = renderToStaticMarkup(createElement(Card, { ...selected, club: "Older club", wage }))
  assert.match(card, /Agente livre/)
  assert.doesNotMatch(card, /123[.,]456|765[.,]432|Older club/)
})
