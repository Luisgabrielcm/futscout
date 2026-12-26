import {competitionSourceIdentityEntity} from '../lib/clubHistoricalCompetition'
import { competitionIdentityByRef, sameCompetitionClub } from "../lib/clubCompetitionIdentity"
import type { PoolClient } from "pg"
import { swapCompetitionDependents, validateDependentRefresh, type DependentRefresh } from "./clubCompetitionAtomicRefresh"
import { assertIndependentCompetitionRefresh } from "./clubCompetitionRefreshGuard"
import { registerNewRealCompetitionIdentity } from "./clubCompetitionIdentityRegistration"
import { requirePublicationRootGuard, type FrozenRootGuard } from "./clubRootBaseline"
import { competitionFresh } from "../lib/clubCompetitionIntegrity"
import { validateCompetitionBundle, type CompetitionBundle } from "../lib/clubCompetitionPublication"
import { storeIndexedCompetition } from './indexedClubProjection'
import {syncClubTrophiesAfterCompetition,syncClubTrophiesAfterSeason,revertClubTrophiesForSource} from './clubTrophyAutomation'

/** Explicit offline job only. Caller owns a dedicated connection; no runtime API calls or retries. */
export async function publishClubCompetition(db: PoolClient, bundle: CompetitionBundle, expectedPublication: string | null, expectedRevision: number, now = new Date(), options: { incremental?: boolean; registerNewRealIdentity?: boolean; rootGuard?: FrozenRootGuard; dependents?: readonly DependentRefresh[]; gatewayTransaction?: boolean; publicScope?:readonly string[] } = {}) {
  validateCompetitionBundle(bundle)
  if (!competitionFresh(new Date(bundle.plan.fetchedAt), now)) throw Error("COMPETITION_SOURCE_EXPIRED")
  const p = bundle.plan, id = `cp-${p.contentHash}`
  if (options.dependents) {
    if (!expectedPublication || (!options.rootGuard && !options.gatewayTransaction)) throw Error("COMPETITION_REFRESH_BASELINE_REQUIRED")
    validateDependentRefresh(options.dependents, expectedPublication, p)
  }
  const binding = competitionIdentityByRef(p.identityBinding)
  if (!options.gatewayTransaction) await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE")
  try {
    await db.query("SET LOCAL statement_timeout = '8s'")
    if (options.registerNewRealIdentity || options.rootGuard) await requirePublicationRootGuard(db, options.rootGuard)
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`club-competition:${p.leagueId}`])
    if (options.registerNewRealIdentity) {
      await registerNewRealCompetitionIdentity(db, p)
    }
    const league = await db.query('SELECT id,country FROM "League" WHERE id=$1 FOR SHARE', [p.leagueId])
    const identity = await db.query('SELECT "providerEntityId" FROM "BrandAssetIdentity" WHERE "entityType"=\'LEAGUE\' AND "entityId"=$1 AND provider=\'api-football\' AND status=\'VERIFIED\' FOR SHARE', [competitionSourceIdentityEntity(p.leagueId)])
    if (league.rows[0]?.country !== p.leagueCountry || identity.rowCount !== 1 || identity.rows[0].providerEntityId !== String(p.providerLeagueId)) throw Error("COMPETITION_LEAGUE_BINDING_CHANGED")
    const clubs = await db.query('SELECT id,slug,"externalId","apiFootballId","leagueId","eaImportVisibility" FROM "Club" WHERE id=ANY($1::text[]) ORDER BY id FOR SHARE', [p.clubs.map(c => c.id)])
    if (clubs.rowCount !== p.clubs.length || p.clubs.some(c => !clubs.rows.some(r => r.id === c.id && r.slug === c.slug && (binding ? sameCompetitionClub(binding, r) && binding.members.some(m => m.clubId === r.id && m.providerTeamId === c.apiFootballId) : r.apiFootballId === c.apiFootballId && r.leagueId === p.leagueId) && r.eaImportVisibility === "PUBLIC"))) throw Error("COMPETITION_CLUB_BINDING_CHANGED")
    if (options.gatewayTransaction) await db.query('LOCK TABLE "ClubRealSeasonCurrent" IN SHARE ROW EXCLUSIVE MODE')
    const head = await db.query('SELECT "publicationId",revision FROM "ClubCompetitionCurrent" WHERE "leagueId"=$1 FOR UPDATE', [p.leagueId])
    const current = head.rows[0]?.publicationId ?? null
    // Reconciliation is read-only when already current; never repeat inserts.
    if (current === id) {
      if (options.gatewayTransaction && head.rows[0].revision !== expectedRevision + 1) throw Error("COMPETITION_REVISION_CHANGED")
      if (options.dependents) {
        if (head.rows[0].revision !== expectedRevision + 1) throw Error("COMPETITION_REVISION_CHANGED")
        await swapCompetitionDependents(db, id, options.dependents, true, true)
      }
      if (!options.gatewayTransaction) await db.query("ROLLBACK")
      return { id, status: "ALREADY_CURRENT", revision: head.rows[0].revision }
    }
    if (current !== expectedPublication || (head.rows[0]?.revision ?? 0) !== expectedRevision) throw Error("COMPETITION_REVISION_CHANGED")
    if (options.dependents) await swapCompetitionDependents(db, current!, options.dependents)
    else await assertIndependentCompetitionRefresh(db, current)
    await db.query('INSERT INTO "LeagueStandingsSnapshot" (id,"leagueId",provider,"providerLeagueId",season,payload,"contentHash","fetchedAt","publishedAt") VALUES($1,$2,$9,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING', [p.standingsId,p.leagueId,p.providerLeagueId,p.season,JSON.stringify(bundle.standings),p.standingsHash,p.fetchedAt,now,p.standingsAuthority?'DIMAYOR':'API_FOOTBALL'])
    for (const club of p.clubs) {
      const fixture = bundle.fixtures.find(f => f.clubId === club.id)!
      await db.query('INSERT INTO "ClubFixtureSnapshot" (id,"clubId",provider,"providerLeagueId","providerTeamId",season,payload,"contentHash","fetchedAt","publishedAt") VALUES($1,$2,\'API_FOOTBALL\',$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING', [club.fixturesId,club.id,p.providerLeagueId,club.apiFootballId,p.season,JSON.stringify(fixture.payload),club.fixtureHash,p.fetchedAt,now])
    }
    const existing = await db.query('SELECT manifest FROM "ClubCompetitionPublication" WHERE id=$1', [id])
    if (existing.rowCount) throw Error("COMPETITION_ALREADY_RECORDED_RECONCILE")
    await db.query('INSERT INTO "ClubCompetitionPublication" (id,"leagueId",manifest,"sourceEvidence","previousPublicationId","publishedAt") VALUES($1,$2,$3,$4,$5,$6)', [id,p.leagueId,JSON.stringify(p),JSON.stringify(bundle.sourceEvidence),current,now])
    await storeIndexedCompetition(db, bundle)
    const revision = (head.rows[0]?.revision ?? 0) + 1
    await db.query('INSERT INTO "ClubCompetitionCurrent" ("leagueId","publicationId",revision) VALUES($1,$2,$3) ON CONFLICT ("leagueId") DO UPDATE SET "publicationId"=EXCLUDED."publicationId",revision=EXCLUDED.revision', [p.leagueId,id,revision])
    const trophies=await syncClubTrophiesAfterCompetition(db,bundle,options.publicScope??p.clubs.map(c=>c.id))
    for(const dependent of options.dependents??[])await syncClubTrophiesAfterSeason(db,dependent.next,options.publicScope??p.clubs.map(c=>c.id))
    if (!options.gatewayTransaction) await db.query("COMMIT")
    return { id, status: "PUBLISHED", previous: current, revision, clubs: p.clubs.length, sourceHash: p.sourceHash,...(trophies?{trophies}:{}) }
  } catch (error) { if (!options.gatewayTransaction) await db.query("ROLLBACK").catch(() => {}); throw error }
}

/** CAS rollback retains snapshots and receipts. Same uncertainty/reconciliation rule as publication. */
export async function revertClubCompetition(db: PoolClient, leagueId: string, expected: string, expectedRevision: number, options: { incremental?: boolean; registerNewRealIdentity?: boolean; rootGuard?: FrozenRootGuard; dependents?: readonly DependentRefresh[]; gatewayTransaction?: boolean } = {}) {
  if (!options.gatewayTransaction) await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE")
  try {
    await db.query("SET LOCAL statement_timeout='8s'")
    if (options.dependents && !options.gatewayTransaction) await requirePublicationRootGuard(db, options.rootGuard)
    await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`club-competition:${leagueId}`])
    if (options.gatewayTransaction) await db.query('LOCK TABLE "ClubRealSeasonCurrent" IN SHARE ROW EXCLUSIVE MODE')
    const head = await db.query('SELECT "publicationId",revision FROM "ClubCompetitionCurrent" WHERE "leagueId"=$1 FOR UPDATE', [leagueId])
    if (head.rows[0]?.publicationId !== expected || head.rows[0]?.revision !== expectedRevision) throw Error("COMPETITION_REVISION_CHANGED")
    if (!options.dependents) await assertIndependentCompetitionRefresh(db, expected)
    const receipt = await db.query('SELECT "previousPublicationId" FROM "ClubCompetitionPublication" WHERE id=$1 AND "leagueId"=$2', [expected,leagueId])
    if (receipt.rowCount !== 1) throw Error("COMPETITION_RECEIPT_MISSING")
    if (options.dependents) {
      const previous = receipt.rows[0].previousPublicationId
      if (!previous || options.dependents.some(row => row.previous.primaryPublicationId !== previous || row.next.primaryPublicationId !== expected)) {
        throw Error("COMPETITION_DEPENDENT_ROLLBACK_CHANGED")
      }
      await swapCompetitionDependents(db, expected, options.dependents, true)
    }
    await db.query('UPDATE "ClubCompetitionCurrent" SET "publicationId"=$2,revision=revision+1 WHERE "leagueId"=$1', [leagueId,receipt.rows[0].previousPublicationId])
    await revertClubTrophiesForSource(db,expected)
    for(const dependent of options.dependents??[])await revertClubTrophiesForSource(db,'crsp-'+dependent.next.contentHash)
    if (!options.gatewayTransaction) await db.query("COMMIT")
    return { previous: receipt.rows[0].previousPublicationId, revision: expectedRevision + 1 }
  } catch (error) { if (!options.gatewayTransaction) await db.query("ROLLBACK").catch(() => {}); throw error }
}
