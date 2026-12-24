import test from "node:test"
import assert from "node:assert/strict"
import type { PoolClient } from "pg"
import { competitionHash } from "../../../lib/clubCompetitionIntegrity"
import type { ClubSeasonPlan } from "../../../lib/clubRealSeason"
import { swapCompetitionDependents } from "../../../services/clubCompetitionAtomicRefresh"

const club = { id: "club", slug: "club", externalId: "1", apiFootballId: 2, leagueId: "league" }
function plan(primaryPublicationId: string): ClubSeasonPlan {
  const base = { version: 1 as const, club, season: 2026, primaryPublicationId, snapshots: [] }
  return { ...base, contentHash: competitionHash(base) }
}

test("dependent swap verifies the frozen revision and reverses using its immutable parent", async () => {
  const previous = plan("cp-old"), next = plan("cp-new"), rows = [{ previous, next, revision: 5 }]
  const head = { clubId: club.id, season: 2026, publicationId: "crsp-" + previous.contentHash, revision: 5, manifest: previous, previousPublicationId: null as string | null }
  let writes = 0
  const db = { async query(sql: string) {
    if (sql.includes('FOR UPDATE OF c')) return { rows: [head] }
    if (sql.startsWith('SELECT manifest')) return { rows: [{ manifest: previous }] }
    writes++
    return { rowCount: 1 }
  } } as unknown as PoolClient
  await assert.rejects(swapCompetitionDependents(db, "cp-old", []), /DEPENDENT_SET_CHANGED/)
  await assert.rejects(swapCompetitionDependents(db, "cp-old", [{ ...rows[0], revision: 4 }]), /REVISION_CHANGED/)
  assert.equal(writes, 0)
  await swapCompetitionDependents(db, "cp-old", rows)
  assert.equal(writes, 2)
  Object.assign(head, { manifest: next, publicationId: "crsp-" + next.contentHash, revision: 6, previousPublicationId: "crsp-" + previous.contentHash })
  await swapCompetitionDependents(db, "cp-new", rows, true, true)
  assert.equal(writes, 2)
  await swapCompetitionDependents(db, "cp-new", rows, true)
  assert.equal(writes, 3)
})
