import assert from "node:assert/strict"
import { test } from "node:test"
import { observedRealNationalTeams, realTeamPosition } from "../../../lib/playerTeamEvidence"
import { selectedClubShirt } from "../../../lib/nativeFc27Profile"
import type { RealStatisticView } from "../../../lib/realStatistics"

const confirmed: RealStatisticView = {
  id: "verified", season: 2026, apiTeamId: 2, apiLeagueId: 1,
  teamName: "France", competitionName: "World Cup", position: "Attacker",
  appearances: 2, minutes: 150, goals: 1, assists: 0,
  source: "API-Football", observedAt: "2026-07-01T12:00:00.000Z", coverage: "partial",
}

test("a Real national team requires a verified appearance in a recognized competition", () => {
  assert.deepEqual(observedRealNationalTeams([
    { ...confirmed, observedAt: null },
    { ...confirmed, appearances: 0 },
    { ...confirmed, apiLeagueId: 39 },
    { ...confirmed, teamName: "Liverpool" },
    { ...confirmed, competitionName: "Club World Cup" },
  ]), [])
  assert.deepEqual(observedRealNationalTeams([
    { ...confirmed, season: 2022, id: "older" }, confirmed,
  ]), [confirmed])
  assert.equal(realTeamPosition("Attacker", "pt"), "Atacante")
  assert.equal(realTeamPosition("Attacker", "en"), "Forward")
})

test("a Game shirt can be a reference only for the same team and a valid number", () => {
  assert.equal(selectedClubShirt({ eaId: "243", shirt: 10 }, "243"), 10)
  assert.equal(selectedClubShirt({ eaId: "243", shirt: 10 }, "1335"), undefined)
  assert.equal(selectedClubShirt({ eaId: "243", shirt: 0 }, "243"), undefined)
})
