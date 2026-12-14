import test from "node:test"
import assert from "node:assert/strict"
import * as crypto from "node:crypto"
import * as zlib from "node:zlib"
import { readFileSync } from "node:fs"
import * as policy from "../../../lib/genericGameWage"
import { wagePresentation } from "../../../lib/wagePublication"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as catalogParams from "../../../lib/playerCatalogParams"
import * as catalogOrder from "../../../lib/playerCatalogOrder"
import * as playerSelections from "../../../lib/playerSelections"

function fixture() {
  const players: policy.GenericGameWageBinding[] = Array.from({ length: 45 }, (_, i) => ({
    id: `synthetic-player-${i}`, externalId: String(900000 + i), name: `Synthetic ${i}`, position: "MC",
    dateOfBirth: new Date("2000-02-03T00:00:00.000Z"), officialOverall: 60, club: { id: `club-${i}` },
  }))
  const release: policy.GenericGameWageRelease = { version: "generic-game-wage-v1", scope: "GAME_ONLY", asOf: "2026-12-01",
    model: "wage-private-catalog-completion-v1", supplierConsentStatus: "MODEL_B_CONSENT_GAP", donorArtifactSha256: "d".repeat(64),
    rows: players.map(player => ({ playerId: player.id, eaId: player.externalId!, weeklyEur: 1000,
      bindingSha256: policy.genericGameWageBindingHash(player)!, method: "BROAD_FALLBACK", sourceRecordSha256: "e".repeat(64) })),
  }
  const compressed = zlib.brotliCompressSync(JSON.stringify(release))
  const env = { VERCEL_ENV: "production", GENERIC_GAME_WAGE_READ_ENABLED: "1", GENERIC_GAME_WAGE_PRODUCTION_ENABLED: "1",
    GENERIC_GAME_WAGE_BROTLI_BASE64: compressed.toString("base64"),
    GENERIC_GAME_WAGE_BROTLI_SHA256: crypto.createHash("sha256").update(compressed).digest("hex"),
    GENERIC_GAME_WAGE_BATCH_SHA256: policy.genericGameWageHash(release),
    GENERIC_GAME_WAGE_IDS_SHA256: policy.genericGameWageHash(release.rows.map(r => r.eaId).sort()),
  }
  return { players, release, env }
}
function reader() {
  return loadCatalogModule<typeof import("../../../lib/genericGameWage.server")>("lib/genericGameWage.server.ts", {
    "server-only": {}, "node:crypto": crypto, "node:zlib": zlib, "./genericGameWage": policy,
  }, { Buffer })
}

test("45-row private release requires explicit activation, exact batch and exact ID manifest even after caching", () => {
  const api = reader(), { env, release, players } = fixture()
  assert.equal(api.readGenericGameWageRelease(), undefined)
  assert.equal(policy.genericGameWageHash(api.readGenericGameWageRelease(env)), policy.genericGameWageHash(release))
  assert.equal(api.readGenericGameWage(players[0], "GAME", env)?.weeklyEur, 1000)
  for (const patch of [{ GENERIC_GAME_WAGE_READ_ENABLED: "0" }, { GENERIC_GAME_WAGE_PRODUCTION_ENABLED: "0" },
    { VERCEL_ENV: "development" }, { GENERIC_GAME_WAGE_BATCH_SHA256: "0".repeat(64) },
    { GENERIC_GAME_WAGE_IDS_SHA256: "0".repeat(64) }, { GENERIC_GAME_WAGE_BROTLI_SHA256: "0".repeat(64) }])
    assert.equal(api.readGenericGameWageRelease({ ...env, ...patch }), undefined)
  assert(api.readGenericGameWageRelease({ ...env, VERCEL_ENV: "preview", GENERIC_GAME_WAGE_PREVIEW_ENABLED: "1" }))
  assert.equal(api.readGenericGameWageRelease({ ...env, VERCEL_ENV: "preview" }), undefined)
})

test("malformed compressed bytes, excessive output, wrong schema, duplicate identities and nonpositive wages abstain", () => {
  const api = reader(), { env, release } = fixture()
  const configured = (value: unknown) => {
    const b = zlib.brotliCompressSync(JSON.stringify(value))
    return { ...env, GENERIC_GAME_WAGE_BROTLI_BASE64: b.toString("base64"),
      GENERIC_GAME_WAGE_BROTLI_SHA256: crypto.createHash("sha256").update(b).digest("hex"), GENERIC_GAME_WAGE_BATCH_SHA256: policy.genericGameWageHash(value) }
  }
  for (const value of [{}, { ...release, scope: "REAL" }, { ...release, rows: release.rows.slice(1) },
    { ...release, rows: [...release.rows.slice(1), release.rows[1]] },
    { ...release, rows: release.rows.map(r => ({ ...r, weeklyEur: 0 })) },
    { padding: "x".repeat(131073) }]) assert.equal(api.readGenericGameWageRelease(configured(value)), undefined)
  for (const encoded of ["!!!!", "AAAA", env.GENERIC_GAME_WAGE_BROTLI_BASE64 + "\n", "A".repeat(65540)])
    assert.equal(api.readGenericGameWageRelease({ ...env, GENERIC_GAME_WAGE_BROTLI_BASE64: encoded }), undefined)
})

test("validated shared release cannot be mutated and changed manifests still fail closed", () => {
  const api = reader(), { env, players } = fixture()
  const release = api.readGenericGameWageRelease(env)!
  assert(Object.isFrozen(release))
  assert(Object.isFrozen(release.rows))
  assert(Object.isFrozen(release.rows[0]))
  assert.equal(Reflect.set(release.rows[0], "weeklyEur", 999999), false)
  assert.equal(Reflect.set(release, "scope", "REAL"), false)
  assert.equal(api.readGenericGameWage(players[0], "GAME", env)?.weeklyEur, 1000)
  assert.equal(api.readGenericGameWageRelease({ ...env, GENERIC_GAME_WAGE_BATCH_SHA256: "a".repeat(64) }), undefined)
  assert.equal(api.readGenericGameWageRelease(env), release)
})

test("identity, source attributes, birth calendar day and club changes fail closed; REAL never receives simulated wage", () => {
  const { players, release } = fixture(), player = players[0]
  assert(policy.genericGameWage(player, "GAME", release))
  assert.equal(policy.genericGameWage(player, "REAL", release), undefined)
  assert.equal(policy.genericGameWage(player, "GAME"), undefined)
  for (const patch of [{ id: players[1].id }, { externalId: players[1].externalId }, { name: "Changed" },
    { position: "GOL" }, { officialOverall: 61 }, { dateOfBirth: new Date("2001-02-03") },
    { dateOfBirth: new Date(NaN) }, { dateOfBirth: null }, { club: { id: "other-club" } }, { club: null }])
    assert.equal(policy.genericGameWage({ ...player, ...patch }, "GAME", release), undefined)
  assert.equal(policy.genericGameWageBindingHash({ ...player, dateOfBirth: new Date("2000-02-03T04:00:00Z") }), policy.genericGameWageBindingHash(player))
})

test("simulation DTO is explicitly estimated LOW, bilingual and distinct from contractual remuneration", () => {
  const { players, release } = fixture(), wage = policy.genericGameWage(players[0], "GAME", release)!
  assert.equal(wage.kind, "ESTIMATE"); assert.equal(wage.confidence, "LOW"); assert.equal(wage.contractVerified, false)
  assert.equal(wagePresentation(wage, players[0].id, "pt")?.title, "Estimativa salarial para simulação")
  assert.equal(wagePresentation(wage, players[0].id, "en")?.title, "Salary estimate for simulation")
  assert.match(wagePresentation(wage, players[0].id, "pt")!.detail, /Não representa remuneração real/)
  assert.equal(wagePresentation({ ...wage, kind: "RESEARCHED" }, players[0].id, "pt"), null)
})

test("salary-only integration never imports private data, changes generic231 or feeds REAL remuneration", () => {
  const source = readFileSync("lib/genericGameWage.server.ts", "utf8")
  assert.doesNotMatch(source, /node:fs|readFile|fetch\s*\(|console\.|NEXT_PUBLIC_|DIRECT_URL|prisma/)
  assert.doesNotMatch(readFileSync("lib/genericGameWage.ts", "utf8"), /\.private|FutScout\/futscout-app|genericEconomicRelease|readGenericEconomicView/)
  assert.doesNotMatch(readFileSync("app/[locale]/jogadores/[slug]/vida-real/page.tsx", "utf8"), /genericGameWage|simulationOnly/)
  assert.doesNotMatch(readFileSync("app/components/PlayerPublishedEconomics.tsx", "utf8"), /genericGameWage/)
})

test("catalog GAME, EA profile, comparison and favorites receive fallback; REAL catalog and legacy bulk do not", async () => {
  const { players, release } = fixture(), player = { ...players[0], club: null }
  release.rows[0].bindingSha256 = policy.genericGameWageBindingHash(player)!
  const row = catalogPlayer({ id: player.id, externalId: player.externalId, name: player.name,
    position: player.position, dateOfBirth: player.dateOfBirth, officialOverall: player.officialOverall, club: null })
  const dependencies = {
    "server-only": {}, "../lib/prisma": { prisma: { player: {
      findMany: async () => [row], count: async () => 1, findUnique: async () => row,
    } } }, "../mappers/mapDatabasePlayer": mapper,
    "../lib/playerCatalogParams": catalogParams, "../lib/playerCatalogOrder": catalogOrder,
    "../lib/playerSelections": playerSelections,
    "../lib/genericGameWage.server": { readGenericGameWage: (p: policy.GenericGameWageBinding, context: "GAME" | "REAL" = "GAME") => policy.genericGameWage(p, context, release) },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  }
  const catalog = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", dependencies)
  const game = await catalog.getPlayers()
  assert.equal(game.players[0].wage?.simulationOnly, true)
  const real = await catalog.getPlayers({ membershipContext: "REAL" })
  assert(real.players.every(p => !p.wage?.simulationOnly))
  const profile = await catalog.getPlayerBySlug(row.slug)
  assert.equal(profile?.status === "ready" && profile.player.wage?.simulationOnly, true)
  const bulk = await catalog.getAllPlayers()
  assert.equal(bulk[0].wage, undefined)
  const selected = loadCatalogModule<typeof import("../../../services/playerSelectionService")>("services/playerSelectionService.ts", dependencies)
  assert.equal((await selected.getSelectedPlayers([row.slug], 2))[0].wage?.simulationOnly, true)
  assert.equal((await selected.getSelectedPlayers([row.slug]))[0].wage?.simulationOnly, true)
})

test("existing manual and researched wages retain precedence over the generic GAME fallback", async () => {
  const { players, release } = fixture(), player = { ...players[0], club: null }
  release.rows[0].bindingSha256 = policy.genericGameWageBindingHash(player)!
  const row = catalogPlayer({ id: player.id, externalId: player.externalId, name: player.name,
    position: player.position, dateOfBirth: player.dateOfBirth, officialOverall: player.officialOverall, club: null })
  let fallbackCalls = 0
  const existing = { ...policy.genericGameWage(player, "GAME", release)!, weeklyEur: 99, simulationOnly: undefined }
  for (const kind of ["MANUAL", "RESEARCHED"] as const) {
    const api = loadCatalogModule<typeof import("../../../services/playerSelectionService")>("services/playerSelectionService.ts", {
      "server-only": {}, "../lib/prisma": { prisma: { player: { findMany: async () => [row] } } },
      "../mappers/mapDatabasePlayer": mapper, "../lib/playerSelections": playerSelections,
      "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
      "./adminEconomic.server": { readManualEconomics: async () => new Map(), manualWage: () => kind === "MANUAL" ? { ...existing, kind } : undefined },
      "./researchEconomicRead.server": { readResearchEconomics: async () => kind === "RESEARCHED" ? new Map([[player.id, {
        salary: { value: { weeklyAmount: "99", weeklyEur: "99", currency: "EUR", taxType: "UNKNOWN", composition: "UNKNOWN" },
          sourceUrl: "https://example.test/salary", sourcePublishedOn: "2026-12-01" },
      }]]) : new Map() },
      "../lib/genericGameWage.server": { readGenericGameWage: () => { fallbackCalls++; return existing } },
    })
    assert.equal((await api.getSelectedPlayers([row.slug], 2))[0].wage?.weeklyEur, 99)
  }
  assert.equal(fallbackCalls, 0)
})
