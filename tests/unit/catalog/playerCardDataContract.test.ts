import assert from "node:assert/strict"
import { test } from "node:test"
import * as React from "react"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { Prisma } from "../../../app/generated/prisma/client"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { formatCurrency, formatPublishedMoney } from "../../../utils/formatCurrency"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import {homeDiscoveryFixture} from '../../helpers/homeDiscoveryFixture'
import { renderSettledMarkup } from "../../helpers/renderSettledMarkup"

const link = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) =>
  createElement("a", { href, className }, children)

// Keep the real service, mapper, DTO, callers and card. Only infrastructure and
// unrelated interactive/image components are faked; no Prisma client is loaded.
function contractFixture(row: mapper.DatabasePlayer) {
  const service = loadCatalogModule<typeof import("../../../services/playerService")>(
    "services/playerService.ts", {
      "server-only": {},
      "../lib/prisma": { prisma: { $queryRaw: async (query: Prisma.Sql) => {
        if (/AS ids\s*$/.test(query.sql)) return [{ ids: [row.id] }]
        return []
      }, player: {
        count: async () => 1,
        findFirst: async (args: Prisma.PlayerFindFirstArgs) => {
          assert.deepEqual(JSON.parse(JSON.stringify(args.where)), { slug: "staged-player", eaImportVisibility: "PUBLIC" })
          return null
        },
        findMany: async (args: Prisma.PlayerFindManyArgs) => {
          const excluded=typeof args.where?.id==='object'&&args.where.id!==null&&'notIn' in args.where.id
          if(args.select?.id && Object.keys(args.select).length===1)return excluded?[]:[{id:row.id}]
          // include retains scalar columns. Fail if a future query excludes them.
          for (const field of ["potential", "form", "marketValue"] as const) {
            if (args.select) assert.equal(args.select[field], true, `${field} selected`)
            assert.notEqual(args.omit?.[field], true, `${field} not omitted`)
          }
          // Featured queries can request a fill after deduplication.
          return excluded ? [] : [row]
        },
      } } },
      "../mappers/mapDatabasePlayer": mapper,
      "../lib/playerCatalogParams": params,
      "../lib/playerCatalogOrder": order,
      "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
    },
  )
  const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>(
    "app/components/PlayerCard.tsx", {
      "next/link": link,
      "./PlayerImage": () => null,
      "./PlayerActions": () => null,
      "../../utils/formatCurrency": { formatCurrency, formatPublishedMoney },
    },
  )
  const { default: Search } = loadCatalogModule<typeof import("../../../app/components/PlayersSearch")>(
    "app/components/PlayersSearch.tsx", {
      react: React,
      "next/navigation": { usePathname: () => "/pt/jogadores", useRouter: () => ({ push: () => {} }) },
      "./PlayerCard": Card,
      "../../lib/playerCatalogParams": params,
    },
  )
  const { default: Home } = loadCatalogModule<typeof import("../../../app/[locale]/page")>(
    "app/[locale]/page.tsx", {
      "next/server": { connection: async () => {} },
      "next/link": link,
      "../../services/homeDiscovery.server": { getHomeDiscovery: async () => homeDiscoveryFixture(await service.getFeaturedPlayers()) },
      "../components/HomeSearch": () => null,
      "../components/PlayerCard": Card,
    },
  )
  const { default: Cards } = loadCatalogModule<typeof import("../../../app/components/CatalogPlayerCards")>(
    "app/components/CatalogPlayerCards.tsx", { "server-only": {}, "./PlayerCard": Card },
  )
  return { service, Search, Home, Cards }
}

test("hidden player profile exits before loading its relations", async () => {
  const { service } = contractFixture(catalogPlayer())
  assert.equal(await service.getPlayerBySlug("staged-player"), null)
})
test('native NG-FA is searchable as a Game free agent without declaring Real unemployment',async()=>{
 const {service}=contractFixture(catalogPlayer({club:null,eaFreeAgentEvidence:'CONFIRMED'}));const game=await service.getTransferMarketPlayers();assert.equal(game.players.length,1);assert.equal(game.players[0].gameRosterMembership,'NG_FA');assert.equal(game.players[0].transferContext,'GAME');const real=await service.getPlayers({membershipContext:'REAL',clubState:'FREE_AGENT'});assert.equal(real.players.length,0)
})
test('keeper without outfield groups crosses the real catalogue mapper and card',async()=>{
 const row=catalogPlayer({position:'GOL',attributes:null,goalkeeperAttributes:{diving:80,handling:81,kicking:82,positioning:83,reflexes:84,provider:'ea-fc27-bundled-db',observedAt:new Date('2026-12-04T00:00:00Z')}})
 const {service,Search,Cards}=contractFixture(row),result=await service.getPlayers({position:'GOL'});assert.equal(result.players.length,1);assert.equal(result.players[0].attributes,null);const html=renderToStaticMarkup(createElement(Search,{playerCount:result.players.length,leagues:[]},createElement(Cards,{players:result.players,locale:"pt",catalogContext:""})));assert.match(html,/Jogador de teste/)
})

for (const scenario of [
  { name: "valid persisted values", potential: 94, form: "Excelente", marketValue: BigInt(145_000_000),
    expectedPotential: "94", expectedMarket: "€ 145M" },
  { name: "true nulls without overall/form/value fallback", potential: null, form: null, marketValue: null,
    expectedPotential: "—", expectedMarket: "—" },
  { name: "zero potential with an ineligible market reference", potential: 0, form: "Normal", marketValue: BigInt(0),
    expectedPotential: "0", expectedMarket: "—" },
]) {
  test(`catalog query → mapper → callers → PlayerCard preserves ${scenario.name}`, async () => {
    const { service, Search, Home, Cards } = contractFixture(catalogPlayer({
      potential: scenario.potential, form: scenario.form, marketValue: BigInt(999),
      economicCurrents: scenario.marketValue === null ? [] : [{ policyVersion: 'existing-policy', observation: {
        observedAt: new Date("2026-10-06T17:07:25Z"), state: {
          provider: "LIVE_FOOTBALL", field: "MARKET_VALUE", context: "REAL_WORLD", presence: "VALUE",
          amount: new Prisma.Decimal(scenario.marketValue.toString()), currency: "EUR",
          confidence: "HIGH", matchState: "MATCHED", status: "VALID", contentHash: 'fixture-provider',
        },
      } }],
      currentFutscoutPotential: scenario.potential && scenario.potential > 0 ? { estimate: {
        modelVersion: "potential-model-e-v1", status: "EXPERIMENTAL", inputOverall: 80, potentialRaw: scenario.potential,
      } } : null,
    }))
    const { players } = await service.getPlayers()
    assert.equal(players.length, 1)
    assert.equal(players[0].potential, scenario.potential)
    assert.equal(players[0].legacyPotential, scenario.potential)
    assert.equal(players[0].form, scenario.form)
    assert.equal(players[0].marketValue, scenario.marketValue === null || scenario.marketValue === BigInt(0) ? null : Number(scenario.marketValue))
    // The client DTO must not retain Prisma's bigint.
    assert.doesNotThrow(() => JSON.stringify(players))

    for (const html of [
      renderToStaticMarkup(createElement(Search, { playerCount: players.length, leagues: [] }, createElement(Cards, { players, locale: "pt", catalogContext: "" }))),
      await renderSettledMarkup(await Home({})),
    ]) {
      assert.ok(html.includes(`<span>Potencial</span><strong>${scenario.expectedPotential}</strong>`))
      assert.doesNotMatch(html, /Forma|OVR FUTSCOUT/)
      assert.ok(html.includes(`<span class="economicLabel">Salário semanal</span><strong class="economicValue cardMoney">—</strong>`))
      assert.match(html, new RegExp(`<span class="economicLabel">Valor de mercado</span>\\s*<strong class="economicValue cardMoney">${scenario.expectedMarket}</strong>`))
      assert.doesNotMatch(html, /TENDÊNCIA|NaN|undefined/)
      assert.doesNotMatch(html, /Dados estatísticos estimados|Estimated statistical data|estimatedValueNote/)
    }
  })
}

test("mapper retains every supported persisted form independently of absent market trend", () => {
  for (const form of ["Péssima", "Ruim", "Normal", "Boa", "Excelente"] as const) {
    const player = mapper.mapDatabasePlayer(catalogPlayer({ form }))
    assert.equal(player.form, form)
    assert.equal(player.valueTrend, null)
  }
  assert.equal(mapper.mapDatabasePlayer(catalogPlayer({ form: "unsupported" })).form, null)
})
