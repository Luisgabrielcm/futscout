import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { zeroGameSalary, publicContractUntil } from "../../../lib/publicEconomicOverlay"
import { jointTransferViews } from "../../../lib/jointTransferContexts"
import { jointFixture } from "../../fixtures/jointTransfer"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { formatCurrency } from "../../../utils/formatCurrency"
import type { PublishedWage } from "../../../lib/wagePublication"

const base = jointTransferViews(jointFixture(), "2026-12-01")
const player = mapDatabasePlayer(catalogPlayer({ marketValue: BigInt(765432) }))
const wage: PublishedWage = { playerId: player.id, weeklyEur: 123456, kind: "MANUAL", source: "FutScout", period: null,
  confidence: "LOW", contractVerified: false, classification: { taxType: "GROSS", composition: "BASE", method: "MANUAL_ENTRY" } }
const economic = { contract: { until: "2031", precision: "YEAR" as const } }
const dependencies = { "../../utils/formatCurrency": { formatCurrency }, "../../utils/getOverallDifference": { getOverallDifference: () => null }, "./PlayerActions": () => null }
const { default: Header } = loadCatalogModule<typeof import("../../../app/components/PlayerHeader")>("app/components/PlayerHeader.tsx", dependencies)
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>("app/components/PlayerCard.tsx", dependencies)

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
  assert.match(html, /€0/)
  assert.doesNotMatch(html, /123[.,]456/)
  assert.match(html, /2031/)
  assert.match(html, /765[.,]432/)
  assert.deepEqual({ selected, wage, economic }, before)
  assert.equal(publicContractUntil(economic, "pt"), "2031")
})

test("cards keep REAL salary and club label; GAME zero never rewrites membership", () => {
  const transferContexts = { ...base, gameEconomicsZero: false, game: { ...base.game!, clubState: "NOT_IN_SQUAD" as const, playingClub: null } }
  for (const transferContext of ["GAME", "REAL"] as const) {
    const html = renderToStaticMarkup(createElement(Card, { ...player, club: "Original club", transferContexts, transferContext, wage }))
    if (transferContext === "GAME") { assert.match(html, /data-game-salary="zeroed"/); assert.doesNotMatch(html, /123[.,]456/) }
    else { assert.doesNotMatch(html, /data-game-salary="zeroed"/); assert.match(html, /123[.,]456/) }
  }
})

test("missing information and ordinary club membership are never inferred to mean zero", () => {
  assert.equal(zeroGameSalary({}), false)
  assert.equal(zeroGameSalary({ transferContexts: { ...base, gameEconomicsZero: false } }), false)
  assert.equal(zeroGameSalary({ transferContexts: { ...base, gameEconomicsZero: false, game: { ...base.game!, clubState: "UNKNOWN" } } }), false)
})

test("real unemployment zeros GAME salary even if a historic EA squad still has a club", () => {
  const selected = { transferContexts: { ...base, gameEconomicsZero: false,
    real: { ...base.real!, clubState: "FREE_AGENT" as const, playingClub: null } } }
  assert.equal(zeroGameSalary(selected), true)
  assert.equal(zeroGameSalary(selected, "REAL"), false)
})
