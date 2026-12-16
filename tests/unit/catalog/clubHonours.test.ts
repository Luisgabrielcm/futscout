import assert from "node:assert/strict"
import test from "node:test"
import { prepareClubHonours, type ClubHonourObservation } from "../../../lib/clubHonours"

const source = { clubId: "club-1", clubExternalId: "243", sourceUrl: "https://www.realmadrid.com/en-US/the-club/track-record/football" }
const observation: ClubHonourObservation = { ...source, observedAt: "2026-12-16T15:00:00Z", documentHash: "a".repeat(64),
  groups: [{ competitionKey: "uefa-champions-league", competitionName: "Champions League", declaredTotal: 2,
    editions: ["2021-22", "2023-24"] }] }

test("prepares one title per edition with institutional evidence and no roster dependency", () => {
  assert.deepEqual(prepareClubHonours(observation, source).map(row => [row.clubId, row.edition, row.documentHash]),
    [["club-1", "2021-22", "a".repeat(64)], ["club-1", "2023-24", "a".repeat(64)]])
})

test("rejects a substituted club, source or unidentifiable document", () => {
  assert.throws(() => prepareClubHonours(observation, { ...source, clubExternalId: "241" }), /SOURCE_UNVERIFIED/)
  assert.throws(() => prepareClubHonours(observation, { ...source, sourceUrl: "https://example.com/trophies" }), /SOURCE_UNVERIFIED/)
  assert.throws(() => prepareClubHonours({ ...observation, documentHash: "unknown" }, source), /SOURCE_UNVERIFIED/)
  assert.throws(() => prepareClubHonours({ ...observation, observedAt: "2026-12-16" }, source), /SOURCE_UNVERIFIED/)
})

test("rejects incomplete totals, duplicate editions, duplicate competitions and invalid years", () => {
  const group = observation.groups[0]
  for (const changed of [
    { ...group, declaredTotal: 3 },
    { ...group, editions: ["2023-24", "2023-24"] },
    { ...group, editions: ["2023-24", "unknown"] },
  ]) assert.throws(() => prepareClubHonours({ ...observation, groups: [changed] }, source), /EDITION_CONFLICT/)
  assert.throws(() => prepareClubHonours({ ...observation, groups: [group, group] }, source), /EDITION_CONFLICT/)
  assert.throws(() => prepareClubHonours({ ...observation, groups: [] }, source), /EDITION_CONFLICT/)
})
