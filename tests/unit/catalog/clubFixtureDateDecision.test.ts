import assert from "node:assert/strict"
import test from "node:test"
import { applyOfficialFixtureDate, type OfficialFixtureDateDecision } from "../../../lib/clubFixtureDateDecision"
import type { FixtureRow } from "../../../lib/clubCompetitionSnapshot"

// Synthetic provider timestamp. The actual API value must be read from the frozen audit before a decision is registered.
const sourceDate = "2027-02-02T19:00:00Z"
const row: FixtureRow = { id: 1598253, date: sourceDate, homeId: 548, awayId: 541,
  home: "Real Sociedad", away: "Real Madrid", homeGoals: null, awayGoals: null,
  status: "NS", round: "Semi-finals", isHome: true, opponent: "Real Madrid" }
const context = { providerLeagueId: 999, season: 2026 }
const decision: OfficialFixtureDateDecision = { fixtureId: 1598253, ...context,
  homeId: 548, awayId: 541, expectedApiTimestamp: Date.parse(sourceDate)/1000, expectedApiDate: sourceDate, officialDate: "2027-02-03T19:00:00Z",
  officialSourceUrl: "https://rfef.es/es/noticias/la-rfef-presenta-en-estambul-la-supercopa-de-espana-2027" }

test("uses official date for presentation and preserves the original provider value", () => {
  const result = applyOfficialFixtureDate(row, context, decision)
  assert.equal(result.date, "2027-02-03T19:00:00Z")
  assert.equal(result.sourceDate, sourceDate)
  assert.equal(row.date, sourceDate)
  assert.equal(result.dateEvidence, decision.officialSourceUrl)
})

test("rejects a changed fixture, source timestamp, competition, team or completed result", () => {
  for (const [fixture, competition, rule] of [
    [{ ...row, id: 1 }, context, decision],
    [{ ...row, date: "2027-02-03T19:00:00Z" }, context, decision],
    [row, { ...context, providerLeagueId: 1 }, decision],
    [{ ...row, awayId: 1 }, context, decision],
    [{ ...row, status: "FT" }, context, decision],
    [row, context, { ...decision, officialSourceUrl: "https://example.invalid/" }],
  ] as const) assert.throws(() => applyOfficialFixtureDate(fixture, competition, rule), /FIXTURE_DATE_DECISION_NOT_APPLICABLE/)
})
