import type { PoolClient } from "pg"

/** Called while the primary head is locked FOR UPDATE by the existing writer.
 * A refresh must not silently orphan an active cup/European publication bound to it.
 * Until an atomic multi-head rebase is approved, those leagues are explicitly held.
 */
export async function assertIndependentCompetitionRefresh(db: Pick<PoolClient, "query">, publicationId: string | null) {
  if (!publicationId) return
  const dependents = await db.query<{ clubId: string; season: number; publicationId: string }>(
    `SELECT c."clubId", c.season, c."publicationId"
     FROM "ClubRealSeasonCurrent" c
     JOIN "ClubRealSeasonPublication" p ON p.id=c."publicationId"
     WHERE p.manifest->>'primaryPublicationId'=$1
     ORDER BY c."clubId", c.season FOR SHARE OF c,p`, [publicationId])
  if (dependents.rowCount !== 0) {
    throw Object.assign(Error("COMPETITION_DEPENDENT_PUBLICATIONS_REQUIRE_ATOMIC_REBASE"), {
      dependents: dependents.rows,
    })
  }
}
