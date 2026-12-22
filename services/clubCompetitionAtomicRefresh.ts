import type { PoolClient } from "pg"
import { competitionFresh, competitionHash } from "../lib/clubCompetitionIntegrity"
import { validateClubSeasonPlan, type ClubSeasonPlan } from "../lib/clubRealSeason"
import type { CompetitionPlan } from "../lib/clubCompetitionPublication"
import { storeIndexedRealSeason } from './indexedClubProjection'

export type DependentRefresh = { previous: ClubSeasonPlan; next: ClubSeasonPlan; revision: number }
const id = (plan: ClubSeasonPlan) => "crsp-" + plan.contentHash
// Use the same reference shape as the existing club-season writer.
const manifest = (plan: ClubSeasonPlan) => ({
  ...plan,
  snapshots: plan.snapshots.map(({ id, clubId, providerLeagueId, season, contentHash }) =>
    ({ id, clubId, providerLeagueId, season, contentHash })),
})

export function validateDependentRefresh(rows: readonly DependentRefresh[], previousId: string, next: CompetitionPlan) {
  const seen = new Set<string>()
  for (const row of rows) {
    validateClubSeasonPlan(row.previous)
    validateClubSeasonPlan(row.next)
    const club = row.next.club
    if (seen.has(club.id) || !Number.isSafeInteger(row.revision) || row.revision < 1 ||
        row.previous.primaryPublicationId !== previousId || row.next.primaryPublicationId !== "cp-" + next.contentHash ||
        row.previous.season !== next.season || row.next.season !== next.season ||
        competitionHash(row.previous.club) !== competitionHash(club) ||
        !next.clubs.some(c => c.id === club.id && c.apiFootballId === club.apiFootballId)) {
      throw Error("COMPETITION_DEPENDENT_REFRESH_SCOPE_CHANGED")
    }
    for (const snapshot of row.previous.snapshots) {
      const replacement = row.next.snapshots.find(s => s.providerLeagueId === snapshot.providerLeagueId)
      if (!replacement) throw Error("COMPETITION_DEPENDENT_SNAPSHOT_REMOVED")
      const fixtures = new Set(replacement.payload.fixtures.map(f => (f as { fixture: { id: number } }).fixture.id))
      if (snapshot.payload.fixtures.some(f => !fixtures.has((f as { fixture: { id: number } }).fixture.id))) {
        throw Error("COMPETITION_DEPENDENT_FIXTURE_REMOVED")
      }
    }
    seen.add(club.id)
  }
}

/** Called under the primary writer's transaction and locked primary head. */
export async function swapCompetitionDependents(db: PoolClient, primaryId: string, rows: readonly DependentRefresh[], reverse = false, verifyOnly = false) {
  const heads = (await db.query(
    `SELECT c."clubId",c.season,c."publicationId",c.revision,p.manifest,p."previousPublicationId"
     FROM "ClubRealSeasonCurrent" c JOIN "ClubRealSeasonPublication" p ON p.id=c."publicationId"
     WHERE p.manifest->>'primaryPublicationId'=$1 ORDER BY c."clubId",c.season FOR UPDATE OF c`, [primaryId])).rows
  if (heads.length !== rows.length) throw Error("COMPETITION_DEPENDENT_SET_CHANGED")
  for (const row of rows) {
    const from = reverse ? row.next : row.previous
    const to = reverse ? row.previous : row.next
    const revision = row.revision + Number(reverse)
    const head = heads.find(h => h.clubId === from.club.id && h.season === from.season)
    if (!head || head.publicationId !== id(from) || head.revision !== revision ||
        competitionHash(head.manifest) !== competitionHash(manifest(from)) ||
        (reverse && head.previousPublicationId !== id(to))) throw Error("COMPETITION_DEPENDENT_REVISION_CHANGED")
    if (verifyOnly) continue
    if (reverse) {
      const target = (await db.query('SELECT manifest FROM "ClubRealSeasonPublication" WHERE id=$1 AND "clubId"=$2 AND season=$3',
        [id(to), to.club.id, to.season])).rows[0]
      if (!target || competitionHash(target.manifest) !== competitionHash(manifest(to))) throw Error("COMPETITION_DEPENDENT_ROLLBACK_CHANGED")
    } else {
      for (const s of to.snapshots) {
        if (from.snapshots.some(prior => prior.id === s.id)) continue
        if (!competitionFresh(new Date(s.payload.fetchedAt), new Date())) throw Error("REAL_SOURCE_EXPIRED")
        await db.query('INSERT INTO "ClubRealCompetitionSnapshot" (id,"clubId","providerLeagueId",season,payload,"contentHash","fetchedAt","publishedAt") VALUES ($1,$2,$3,$4,$5,$6,$7,now()) ON CONFLICT (id) DO NOTHING',
          [s.id, s.clubId, s.providerLeagueId, s.season, JSON.stringify(s.payload), s.contentHash, s.payload.fetchedAt])
        const stored = (await db.query('SELECT "clubId","providerLeagueId",season,payload,"contentHash","fetchedAt" FROM "ClubRealCompetitionSnapshot" WHERE id=$1', [s.id])).rows[0]
        if (!stored || stored.clubId !== s.clubId || stored.providerLeagueId !== s.providerLeagueId ||
            stored.season !== s.season || stored.contentHash !== s.contentHash ||
            competitionHash(stored.payload) !== competitionHash(s.payload) ||
            new Date(stored.fetchedAt).toISOString() !== new Date(s.payload.fetchedAt).toISOString())
          throw Error("COMPETITION_DEPENDENT_SNAPSHOT_CONFLICT")
      }
      await db.query('INSERT INTO "ClubRealSeasonPublication" (id,"clubId",season,manifest,"previousPublicationId","publishedAt") VALUES ($1,$2,$3,$4,$5,now())',
        [id(to), to.club.id, to.season, JSON.stringify(manifest(to)), id(from)])
      await storeIndexedRealSeason(db, to)
    }
    const changed = await db.query('UPDATE "ClubRealSeasonCurrent" SET "publicationId"=$3,revision=revision+1 WHERE "clubId"=$1 AND season=$2 AND "publicationId"=$4 AND revision=$5',
      [to.club.id, to.season, id(to), id(from), revision])
    if (changed.rowCount !== 1) throw Error("COMPETITION_DEPENDENT_REVISION_CHANGED")
  }
}
