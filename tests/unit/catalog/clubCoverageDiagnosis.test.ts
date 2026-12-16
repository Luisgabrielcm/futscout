import assert from "node:assert/strict"
import test from "node:test"
import { clubCoverageDiagnosis, parseClubDiagnosisIds, type CoverageEvidence } from "../../../lib/clubCoverageDiagnosis"

const now = new Date("2026-12-16T15:00:00Z")
const valid: CoverageEvidence = { teamId: 541, verifiedLeagueId: 140, publicationId: "pub", memberTeamId: 541,
  fetchedAt: "2026-12-16T12:00:00Z", seasonStart: "2026-08-15", seasonEnd: "2027-05-30",
  editionState: null, allowAfterSeasonEnd: false, readable: true }

test("a selected pointer is not coverage when the authenticated reader rejects it", () => {
  assert.equal(clubCoverageDiagnosis({ ...valid, readable: false }, now), "READER_REJECTED_REVIEW")
  assert.equal(clubCoverageDiagnosis(valid, now), "READABLE")
})

test("distinguishes identity and publication gaps from an expired snapshot", () => {
  assert.equal(clubCoverageDiagnosis({ ...valid, teamId: null }, now), "TEAM_ID_MISSING")
  assert.equal(clubCoverageDiagnosis({ ...valid, verifiedLeagueId: null }, now), "LEAGUE_ID_UNVERIFIED")
  assert.equal(clubCoverageDiagnosis({ ...valid, publicationId: null }, now), "PUBLICATION_NOT_SELECTED")
  assert.equal(clubCoverageDiagnosis({ ...valid, memberTeamId: 9 }, now), "CLUB_NOT_IN_SELECTED_EDITION")
  assert.equal(clubCoverageDiagnosis({ ...valid, fetchedAt: "2026-12-13T12:00:00Z" }, now), "SNAPSHOT_STALE_OR_INVALID")
})

test("a past edition cannot appear current without its explicit reviewed exception", () => {
  const ended = { ...valid, seasonEnd: "2026-12-15" }
  assert.equal(clubCoverageDiagnosis(ended, now), "EDITION_NOT_CURRENT")
  assert.equal(clubCoverageDiagnosis({ ...ended, editionState: "SOURCE_CURRENT_AFTER_SCHEDULED_END", allowAfterSeasonEnd: true }, now), "READABLE")
})

test("diagnostic accepts exact Real catalog IDs but rejects unsafe, duplicate or oversized batches", () => {
  assert.deepEqual(parseClubDiagnosisIds(["real-club-review-4cb781e667aea32c6038455d", "cmt9club"]), ["real-club-review-4cb781e667aea32c6038455d", "cmt9club"])
  for (const invalid of [[], ["club", "club"], ["club' OR 1=1"], ["../club"], ["-club"], ["x".repeat(65)], Array.from({length:101},(_,i)=>"club"+i), null]) {
    assert.throws(()=>parseClubDiagnosisIds(invalid), /CLUB_DIAGNOSIS_IDS_INVALID/)
  }
})