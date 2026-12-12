import test from "node:test"
import assert from "node:assert/strict"
import bindings from "../../../lib/official1199ShirtClubBindings.json"
import { exactShirtClubRuleMatches } from "../../../services/official1199ShirtClubNames"
const rule = bindings[0]
const scope = { playerEaId: rule.playerEaId, context: "GAME", snapshotHash: rule.snapshotHash, gameFrameHash: rule.gameFrameHash }
const observed = { id: rule.clubId, eaId: rule.teamEaId, name: rule.squadName, slug: rule.slug, league: rule.league }
const actual = { id: rule.clubId, externalId: rule.teamEaId, name: rule.registeredName, slug: rule.slug, league: rule.league }
test("all 110 independently reviewed exact rules accept only their original pair", () => {
  assert.equal(bindings.length, 110)
  for (const r of bindings) assert.equal(exactShirtClubRuleMatches(r,
    { playerEaId: r.playerEaId, context: "GAME", snapshotHash: r.snapshotHash, gameFrameHash: r.gameFrameHash },
    { id: r.clubId, eaId: r.teamEaId, name: r.squadName, slug: r.slug, league: r.league },
    { id: r.clubId, externalId: r.teamEaId, name: r.registeredName, slug: r.slug, league: r.league }), true)
})
test("unexpected name or different team remains blocked", () => {
  assert.equal(exactShirtClubRuleMatches(rule, scope, observed, { ...actual, name: actual.name + " unexpected" }), false)
  assert.equal(exactShirtClubRuleMatches(rule, scope, { ...observed, name: observed.name + " unexpected" }, actual), false)
  assert.equal(exactShirtClubRuleMatches(rule, scope, observed, { ...actual, externalId: "99999999" }), false)
})
test("rule cannot cross player, REAL context, snapshot, frame, slug or league", () => {
  for (const change of [{ playerEaId: "999999" }, { context: "REAL" }, { snapshotHash: "0".repeat(64) }, { gameFrameHash: "0".repeat(64) }])
    assert.equal(exactShirtClubRuleMatches(rule, { ...scope, ...change }, observed, actual), false)
  assert.equal(exactShirtClubRuleMatches(rule, scope, observed, { ...actual, slug: "changed" }), false)
  assert.equal(exactShirtClubRuleMatches(rule, scope, observed, { ...actual, league: { ...actual.league, id: "changed" } }), false)
})
