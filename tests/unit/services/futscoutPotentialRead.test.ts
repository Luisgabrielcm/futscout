import assert from "node:assert/strict"
import { test } from "node:test"
import { readFutscoutPotential, futscoutPotentialReadSelect } from "../../../lib/futscoutPotential/read"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

const current = (inputOverall = 89, potentialRaw = 91.38979545750449) => ({ estimate: {
  modelVersion: "potential-model-e-v1", status: "EXPERIMENTAL" as const, inputOverall, potentialRaw,
} })

test("native catalog potential preserves legacy and never publishes an experimental estimate", () => {
  const result = readFutscoutPotential({ potential: 92, currentFutscoutPotential: current() })
  assert.equal(result.potential, 92)
  assert.equal(result.legacyPotential, 92)
  assert.equal(result.futscoutPotential, null)
  assert.equal(result.potentialReadState, "READY")
})
test("absent/withdrawn experimental estimate preserves the published EA potential", () => {
  for (const selected of [undefined, null, { estimate: null }]) {
    const result = readFutscoutPotential({ potential: 94, currentFutscoutPotential: selected })
    assert.equal(result.potential, 94)
    assert.equal(result.potentialReadState, "READY")
    assert.equal(result.legacyPotential, 94)
  }
})
test("mature player futurePeak below OVR preserves careerCeiling", () => {
  assert.equal(readFutscoutPotential({ potential: 88, currentFutscoutPotential: current(88, 86.57) }).potential, 88)
})
test("invalid or unknown experimental estimates cannot replace the EA potential", () => {
  const c = current()
  assert.equal(readFutscoutPotential({ potential: 99, currentFutscoutPotential: { estimate: { ...c.estimate, status: "INVALID" } } }).potentialReadState, "READY")
  assert.equal(readFutscoutPotential({ potential: 99, currentFutscoutPotential: current(89, NaN) }).potential, 99)
  assert.equal(readFutscoutPotential({ potential: 99, currentFutscoutPotential: { estimate: { ...c.estimate, modelVersion: "other" } } }).potentialReadState, "READY")
})

function fixture(size: number) {
  let lists = 0, profiles = 0
  const rows = Array.from({ length: size }, (_, n) => catalogPlayer({ id: String(n), potential: 92, currentFutscoutPotential: current() }))
  const infrastructure = { prisma: { player: {
    count: async () => size,
    findMany: async (args: { include?: { currentFutscoutPotential?: unknown }; select?: { currentFutscoutPotential?: unknown } }) => {
      lists++; assert.deepEqual(args.include?.currentFutscoutPotential ?? args.select?.currentFutscoutPotential, futscoutPotentialReadSelect); return rows
    },
    findFirst: async (args: { include?: { currentFutscoutPotential: unknown }; select?: { eaImportVisibility?: boolean } }) => {
      profiles++
      if (args.select) { assert.equal(args.select.eaImportVisibility, true); return { eaImportVisibility: "PUBLIC" } }
      assert.deepEqual(args.include?.currentFutscoutPotential, futscoutPotentialReadSelect)
      return rows[0]
    },
  } } }
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": infrastructure, "../mappers/mapDatabasePlayer": mapper,
    "../lib/playerCatalogParams": params, "../lib/playerCatalogOrder": order,
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const clubs = loadCatalogModule<typeof import("../../../services/clubService")>("services/clubService.ts", {
    "./clubMembershipCatalog.server": { getClubMembership: async () => ({ playerIds: rows.map(row => row.id) }) },
    "server-only": {}, react: { cache: (fn: unknown) => fn }, "../lib/prisma": infrastructure,
    "../lib/directoryCatalogParams": {}, "./playerService": service,
    "./clubIdentityAliases": {}, "./brandAssetReadService": {},
  })
  return { service, clubs, counts: () => ({ lists, profiles }) }
}
test("catalog/search/filter and club scoped read have constant list query count", async () => {
  for (const size of [1, 24, 100]) {
    const f = fixture(size)
    const result = await f.service.getPlayers({ search: "Pedri", minOverall: 80 }, { clubId: "fixture" })
    assert.equal(result.players.length, size)
    assert.ok(result.players.every(p => p.potential === 92 && p.legacyPotential === 92))
    assert.equal(f.counts().lists, 1)
    const roster = await f.clubs.getClubRoster("fixture")
    assert.ok(roster.every(p => p.potential === 92))
    assert.equal(f.counts().lists, 2)
  }
})
test("profile checks visibility before loading the same potential contract", async () => {
  const f = fixture(1)
  const result = await f.service.getPlayerBySlug("fixture")
  assert.equal(result?.status, "ready")
  if (result?.status === "ready") assert.equal(result.player.potential, 92)
  assert.deepEqual(f.counts(), { lists: 0, profiles: 1 })
})
