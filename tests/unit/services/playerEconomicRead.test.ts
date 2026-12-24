import assert from "node:assert/strict"
import { test } from "node:test"
import { Prisma } from "../../../app/generated/prisma/client"
import { readEconomicMarketValue, economicMarketValueReadSelect } from "../../../lib/economicData/read"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { renderToStaticMarkup } from "react-dom/server"
import { formatCurrency, formatCompactCurrency } from "../../../utils/formatCurrency"
import { getOverallDifference } from "../../../utils/getOverallDifference"
import type { ReactElement } from "react"
import publicationHolds from '../../../lib/economicData/publicationHolds.json'

const current = (value: number) => [{ observation: { observedAt: new Date("2026-10-06T17:07:25.602Z"), state: {
  field: "MARKET_VALUE", context: "REAL_WORLD", provider: "LIVE_FOOTBALL", presence: "VALUE", amount: new Prisma.Decimal(value),
  currency: "EUR", confidence: "HIGH", matchState: "MATCHED", status: "VALID",
} } }]
const identity = { id: 'fixture-player', externalId: '999999' }

test("five canaries project EUR, provenance and actual observation timestamp", () => {
  for (const [name, value] of [["Haaland", 220e6], ["Vini", 130e6], ["Mbappé", 200e6], ["Yamal", 220e6], ["Pedri", 150e6]] as const) {
    const result = readEconomicMarketValue({ ...identity, economicCurrents: current(value) })
    assert.equal(result.marketValue, value, name); assert.equal(result.marketCurrency, "EUR")
    assert.equal(result.marketValueReadState, "READY"); assert.equal(result.economicMarketValue?.provider, "LIVE_FOOTBALL")
    assert.equal(result.economicMarketValue?.observedAt, "2026-10-06T17:07:25.602Z")
  }
})
test("absence never falls back to legacy; the positive-value publication policy retains observed zero", () => {
  const legacy = { marketValue: 999999, economicCurrents: [] }
  assert.equal(readEconomicMarketValue(legacy).marketValue, null)
  assert.equal(readEconomicMarketValue({ ...identity, economicCurrents: current(0) }).marketValue, null)
  const invalid = current(1); invalid[0].observation.state.currency = "USD"
  assert.equal(readEconomicMarketValue({ ...identity, economicCurrents: invalid }).marketValue, null)
})

test('frozen holds override valid currents and legacy amounts without changing raw data', () => {
  for (const entry of publicationHolds.entries) {
    const row = { id: entry.playerId, externalId: entry.eaId, economicCurrents: current(100), marketValue: 999 }
    const before = JSON.stringify(row)
    const result = readEconomicMarketValue(row)
    assert.equal(result.marketValue, null)
    assert.equal(result.marketValueReadState, 'PUBLICATION_HELD')
    assert.equal(result.economicMarketValue?.method, 'LIVE_FOOTBALL_EXISTING_CURRENT')
    // Decimal prototype is deliberately preserved by the reader.
    assert.equal(row.economicCurrents[0].observation.state.amount.toString(), '100')
    assert.equal(JSON.stringify(row), before)
    assert.deepEqual(readEconomicMarketValue(row), result)
    // Either stable identity is sufficient to keep a hold; mismatches never clear it.
    assert.equal(readEconomicMarketValue({ ...row, id: 'changed-local-id' }).marketValue, null)
    assert.equal(readEconomicMarketValue({ ...row, externalId: 'different-ea-id' }).marketValue, null)
  }
})

test('missing identity, duplicate currents and unapproved providers cannot publish', () => {
  assert.equal(readEconomicMarketValue({ economicCurrents: current(100) }).marketValue, null)
  assert.equal(readEconomicMarketValue({ ...identity, economicCurrents: [...current(100), ...current(200)] }).marketValue, null)
  const unapproved = current(100)
  unapproved[0].observation.state.provider = 'FUTSCOUT'
  assert.equal(readEconomicMarketValue({ ...identity, economicCurrents: unapproved }).marketValue, null)
})
test("source-currency scope retains monetary units while catalog remains EUR-only", () => {
  for (const currency of ["USD", "GBP", "BRL"]) {
    const row = { economicCurrents: current(1234.56) }
    row.economicCurrents[0].observation.state.currency = currency
    assert.equal(readEconomicMarketValue(row).marketValueReadState, "INVALID_CURRENT")
    const detail = readEconomicMarketValue(row, "SOURCE")
    assert.equal(detail.marketValueReadState, "READY")
    assert.equal(detail.marketValue, 1234.56)
    assert.equal(detail.marketCurrency, currency)
    assert.equal(detail.economicMarketValue?.observedAt, "2026-10-06T17:07:25.602Z")
  }
})
test("source-currency scope preserves identity, selection, context and amount gates", () => {
  for (const patch of [{ currency: "ZZZ" }, { currency: "usd" }, { currency: "" },
    { confidence: "LOW" }, { matchState: "AMBIGUOUS" }, { context: "EA_CAREER" },
    { presence: "NULL" }, { status: "REJECTED" }, { amount: new Prisma.Decimal(-1) },
    { amount: new Prisma.Decimal("9007199254740992") }]) {
    const row = { economicCurrents: current(1234.56) }
    Object.assign(row.economicCurrents[0].observation.state, patch)
    assert.equal(readEconomicMarketValue(row, "SOURCE").marketValueReadState, "INVALID_CURRENT")
  }
  assert.equal(readEconomicMarketValue({ economicCurrents: [] }, "SOURCE").marketValueReadState, "MISSING_CURRENT")
  assert.equal(readEconomicMarketValue({ economicCurrents: [...current(1), ...current(2)] }, "SOURCE").marketValueReadState, "INVALID_CURRENT")
  const zero = { economicCurrents: current(0) }
  zero.economicCurrents[0].observation.state.currency = "USD"
  assert.equal(readEconomicMarketValue(zero, "SOURCE").marketValue, 0)
})
test("catalog/profile and roster use bounded relation queries without N+1", async () => {
  const rows = [220e6, 130e6, 200e6, 220e6, 150e6, null].map((v, i) => ({ ...catalogPlayer({ id: String(i), marketValue: BigInt(999) }), economicCurrents: v === null ? [] : current(v) }))
  let queries = 0
  const infrastructure = { prisma: { player: {
    count: async () => rows.length,
    findMany: async (args: { include?: { economicCurrents?: unknown }; select?: { economicCurrents?: unknown } }) => {
      queries++; assert.deepEqual(args.include?.economicCurrents ?? args.select?.economicCurrents, economicMarketValueReadSelect); return rows
    },
    findFirst: async (args: { select?: { eaImportVisibility?: boolean } }) => {
      queries++
      if (args.select) { assert.equal(args.select.eaImportVisibility, true); return { eaImportVisibility: "PUBLIC" } }
      return rows[0]
    },
  } } }
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": infrastructure, "../mappers/mapDatabasePlayer": mapper,
    "../lib/playerCatalogParams": params, "../lib/playerCatalogOrder": order,
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const page = await service.getPlayers()
  assert.deepEqual(page.players.map(p => p.marketValue), [220e6, 130e6, 200e6, 220e6, 150e6, null]); assert.equal(queries, 1)
  const profile = await service.getPlayerBySlug("fixture"); assert.equal(profile?.status, "ready")
  if (profile?.status === "ready") assert.equal(profile.player.marketValue, 220e6)
  const clubs = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "./clubMembershipCatalog.server": { getClubMembership: async () => ({ playerIds: rows.map(row => row.id) }) },
    "server-only": {}, react: { cache: (fn: unknown) => fn }, "../lib/prisma": infrastructure, "./playerService": service,
    "../lib/directoryCatalogParams": {}, "./clubIdentityAliases": {}, "./brandAssetReadService": {},
  })
  assert.deepEqual((await clubs.getClubRoster("fixture")).map(p => p.marketValue), [220e6, 130e6, 200e6, 220e6, 150e6, null])
  assert.equal(queries, 3)
})
test("existing No jogo header displays canaries, zero and neutral absence", () => {
  const Header = loadCatalogModule<{ default: (props: unknown) => ReactElement }>("app/components/PlayerHeader.tsx", {
    "../../utils/formatCurrency": { formatCurrency },
    "../../utils/getOverallDifference": { getOverallDifference },
  }).default
  for (const amount of [220e6, 130e6, 200e6, 150e6, 0, null]) {
    const player = { ...mapper.mapDatabasePlayer(catalogPlayer()), marketValue: amount }
    const html = renderToStaticMarkup(Header({ player, valueContext: "career-mode", locale: "pt" }))
    assert.ok(html.includes(amount === null ? '—' : formatCompactCurrency(amount)))
    assert.ok(!html.includes("VALOR CAREER MODE"))
  }
})
