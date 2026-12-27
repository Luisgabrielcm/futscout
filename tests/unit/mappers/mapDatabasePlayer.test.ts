import assert from "node:assert/strict"
import { test } from "node:test"
import { mapDatabasePlayer, mapDatabasePlayerProfile } from "../../../mappers/mapDatabasePlayer"
import { catalogPlayer } from "../../fixtures/catalogPlayer"

test("profile without attributes returns an explicit incomplete state without crashing", () => {
  const row = catalogPlayer({ attributes: null })
  assert.deepEqual(mapDatabasePlayerProfile(row), {
    status: "incomplete", id: row.id, name: "Jogador de teste",
  })
  assert.equal(row.attributes, null)
})
test('confirmed EA free-agent container maps only a Game marker, not a Real club status',()=>{
 const p=mapDatabasePlayer(catalogPlayer({club:null,eaFreeAgentEvidence:'CONFIRMED'}));assert.equal(p.gameRosterMembership,'NG_FA');assert.equal(p.club,null);assert.equal(p.clubContexts,undefined)
 assert.equal(mapDatabasePlayer(catalogPlayer({eaFreeAgentEvidence:'SOURCE_POSSIBLE'})).gameRosterMembership,undefined)
})
test('keeper with native GK attributes is ready without fabricated outfield groups',()=>{
 const row=catalogPlayer({position:'GOL',attributes:null,goalkeeperAttributes:{diving:80,handling:81,kicking:82,positioning:83,reflexes:84,provider:'ea-fc27-bundled-db',observedAt:new Date('2026-12-04T00:00:00Z')}})
 const profile=mapDatabasePlayerProfile(row);assert.equal(profile.status,'ready');if(profile.status!=='ready')assert.fail('expected ready keeper');assert.equal(profile.player.attributes,null);assert.equal(profile.player.goalkeeperAttributes?.reflexes,84)
 assert.equal(mapDatabasePlayerProfile({...row,goalkeeperAttributes:null}).status,'incomplete')
})

test("incomplete profile does not fabricate attributes or invoke position scoring", () => {
  // Even an incomplete legacy row with an invalid position is safely identified first.
  const profile = mapDatabasePlayerProfile(catalogPlayer({ attributes: null, position: "legacy" }))
  assert.equal(profile.status, "incomplete")
  assert.equal(Object.hasOwn(profile, "player"), false)
  assert.equal(Object.hasOwn(profile, "attributes"), false)
})

test("ready profile preserves available attributes and missing optional data", () => {
  const profile = mapDatabasePlayerProfile(catalogPlayer())
  assert.equal(profile.status, "ready")
  if (profile.status !== "ready") assert.fail("expected ready profile")
  assert(profile.player.attributes)
  assert.equal(profile.player.attributes.pace.overall, 80)
  assert.equal(profile.player.attributes.pace.acceleration, 81)
  assert.equal(profile.player.dynamicOverall, null)
  assert.equal(profile.player.potential, null)
  assert.equal(profile.player.marketValue, null)
  assert.equal(profile.player.form, null)
  assert.equal(profile.player.age, null)
  assert.equal(profile.player.valueTrend, null)
})

test("an available market value does not imply a stable trend", () => {
  const player = mapDatabasePlayer(catalogPlayer({ marketValue: BigInt(50_000_000) }))
  assert.equal(player.marketValue, 50_000_000)
  assert.equal(player.valueTrend, null)
})

test("goalkeeper general information is preserved without inventing keeper statistics", () => {
  const profile = mapDatabasePlayerProfile(catalogPlayer({
    position: "GOL", height: 190, nationality: "Brasil", officialOverall: 85,
  }))
  if (profile.status !== "ready") assert.fail("expected ready profile")
  assert(profile.player.attributes)
  assert.equal(profile.player.position, "GOL")
  assert.equal(profile.player.height, 190)
  assert.equal(profile.player.nationality, "Brasil")
  assert.equal(profile.player.baseOverall, 85)
  assert.equal(Object.hasOwn(profile.player.attributes, "goalkeeping"), false)
  assert.equal(profile.player.goalkeeperAttributes, null)
})

test("dedicated goalkeeper attributes cross the database mapper without touching outfield groups", () => {
  const profile = mapDatabasePlayerProfile(catalogPlayer({
    position: "GOL",
    goalkeeperAttributes: {
      diving: 88, handling: 86, kicking: 84, positioning: 89, reflexes: 90,
      provider: "ea-ratings", observedAt: new Date("2026-09-19T00:00:00.000Z"),
    },
  }))
  if (profile.status !== "ready") assert.fail("expected ready profile")
  assert(profile.player.attributes)
  assert.deepEqual(profile.player.goalkeeperAttributes, {
    diving: 88, handling: 86, kicking: 84, positioning: 89, reflexes: 90,
    provider: "ea-ratings", observedAt: "2026-09-19T00:00:00.000Z",
  })
  assert.equal(Object.hasOwn(profile.player.attributes, "goalkeeping"), false)
})

test("Real cards preserve stored attributes without reading the private Game profile", () => {
  const row = catalogPlayer({ externalId: "999999999" })
  const player = mapDatabasePlayer(row, "REAL")
  assert.equal(player.nativeGameProfile, null)
  assert.equal(player.attributes?.pace.overall, row.attributes!.pace)
  assert.equal(player.id, row.id)
})
