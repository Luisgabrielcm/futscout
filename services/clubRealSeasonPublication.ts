import {requirePublicationRootGuard, rollbackPreservingPrimary, type FrozenRootGuard} from './clubRootBaseline';
import type { PoolClient } from "pg";
import { competitionHash, competitionFresh } from "../lib/clubCompetitionIntegrity";
import { validateClubSeasonPlan, type ClubSeasonPlan } from "../lib/clubRealSeason";
import { storeIndexedRealSeason } from './indexedClubProjection';
export const clubSeasonManifest = (plan: ClubSeasonPlan) => ({ ...plan, snapshots: plan.snapshots.map(s => ({ id: s.id, clubId: s.clubId, providerLeagueId: s.providerLeagueId, season: s.season, contentHash: s.contentHash })) });
/** Explicit administrative writer. One club/season is atomic; never retries an uncertain commit. */
export async function publishClubRealSeason(db: PoolClient, plan: ClubSeasonPlan, expected: string | null, expectedRevision: number, guard: FrozenRootGuard) {
    validateClubSeasonPlan(plan);
    if (plan.snapshots.some(s => s.providerLeagueId === 140))
        throw Error('PRIMARY_LEAGUE_SNAPSHOT_IS_READ_ONLY');
    const id = 'crsp-' + plan.contentHash, manifest = clubSeasonManifest(plan);
    await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    try {
        await db.query("SET LOCAL statement_timeout='8s'");
        // Acquire source table locks before the first SELECT fixes the SERIALIZABLE snapshot.
        const rootBaseline = await requirePublicationRootGuard(db, guard);
        await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`club-real-season:${plan.club.id}:${plan.season}`]);
        const club = (await db.query('SELECT id,slug,"externalId","apiFootballId","leagueId","eaImportVisibility" FROM "Club" WHERE id=$1 FOR SHARE', [plan.club.id])).rows[0];
        if (!club || club.eaImportVisibility !== 'PUBLIC' || Object.entries(plan.club).some(([k, v]) => club[k] !== v))
            throw Error('REAL_CLUB_BINDING_CHANGED');
        const base = (await db.query('SELECT c."publicationId",p.manifest FROM "ClubCompetitionCurrent" c JOIN "ClubCompetitionPublication" p ON p.id=c."publicationId" WHERE c."publicationId"=$1 FOR SHARE OF c,p', [plan.primaryPublicationId])).rows;
        if (base.length !== 1)
            throw Error('REAL_PRIMARY_PUBLICATION_CHANGED');
        const {contentHash:primaryHash,...primaryFields}=base[0].manifest;
        if('cp-'+primaryHash!==plan.primaryPublicationId||competitionHash(primaryFields)!==primaryHash)throw Error('REAL_PRIMARY_PUBLICATION_INTEGRITY_FAILED');
        if (base[0].manifest.season !== plan.season || !base[0].manifest.clubs.some((c: {
            id: string;
            apiFootballId: number;
        }) => c.id === plan.club.id && c.apiFootballId === plan.club.apiFootballId))
            throw Error('REAL_PRIMARY_MEMBERSHIP_CHANGED');
        const head = (await db.query('SELECT "publicationId",revision FROM "ClubRealSeasonCurrent" WHERE "clubId"=$1 AND season=$2 FOR UPDATE', [club.id, plan.season])).rows[0];
        if (head?.publicationId === id) {
            await db.query('ROLLBACK');
            return { id, status: 'ALREADY_CURRENT', revision: head.revision };
        }
        if ((head?.publicationId ?? null) !== expected || (head?.revision ?? 0) !== expectedRevision)
            throw Error('REAL_SEASON_REVISION_CHANGED');
        for (const snapshot of plan.snapshots) {
            const existing = (await db.query('SELECT "clubId","providerLeagueId",season,"contentHash",payload FROM "ClubRealCompetitionSnapshot" WHERE id=$1', [snapshot.id])).rows[0];
            if (existing) {
                if (existing.clubId !== snapshot.clubId || existing.providerLeagueId !== snapshot.providerLeagueId || existing.season !== snapshot.season || existing.contentHash !== snapshot.contentHash || competitionHash(existing.payload) !== competitionHash(snapshot.payload))
                    throw Error('REAL_EXISTING_SNAPSHOT_CHANGED');
                continue;
            }
            if (!competitionFresh(new Date(snapshot.payload.fetchedAt), new Date()))
                throw Error('REAL_SOURCE_EXPIRED');
            await db.query('INSERT INTO "ClubRealCompetitionSnapshot" (id,"clubId","providerLeagueId",season,payload,"contentHash","fetchedAt","publishedAt")VALUES($1,$2,$3,$4,$5,$6,$7,now())', [snapshot.id, club.id, snapshot.providerLeagueId, snapshot.season, JSON.stringify(snapshot.payload), snapshot.contentHash, snapshot.payload.fetchedAt]);
        }
        if ((await db.query('SELECT id FROM "ClubRealSeasonPublication" WHERE id=$1', [id])).rowCount)
            throw Error('REAL_SEASON_ALREADY_RECORDED_RECONCILE');
        await db.query('INSERT INTO "ClubRealSeasonPublication"(id,"clubId",season,manifest,"previousPublicationId","publishedAt")VALUES($1,$2,$3,$4,$5,now())', [id, club.id, plan.season, JSON.stringify(manifest), expected]);
        await storeIndexedRealSeason(db, plan);
        const revision = expectedRevision + 1;
        await db.query('INSERT INTO "ClubRealSeasonCurrent"("clubId",season,"publicationId",revision)VALUES($1,$2,$3,$4)ON CONFLICT("clubId",season)DO UPDATE SET "publicationId"=EXCLUDED."publicationId",revision=EXCLUDED.revision', [club.id, plan.season, id, revision]);
        await db.query('COMMIT');
        return { id, status: 'PUBLISHED', revision, previous: expected, clubId: club.id, contentHash: plan.contentHash, rootBaseline };
    }
    catch (e) {
        await rollbackPreservingPrimary(db, e);
        throw e;
    }
}
export async function revertClubRealSeason(db: PoolClient, clubId: string, season: number, expected: string, revision: number, guard: FrozenRootGuard) { await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE'); try {
    await db.query("SET LOCAL statement_timeout='8s'");
    const rootBaseline = await requirePublicationRootGuard(db, guard);
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`club-real-season:${clubId}:${season}`]);
    const head = (await db.query('SELECT "publicationId",revision FROM "ClubRealSeasonCurrent" WHERE "clubId"=$1 AND season=$2 FOR UPDATE', [clubId, season])).rows[0];
    if (head?.publicationId !== expected || head.revision !== revision)
        throw Error('REAL_SEASON_REVISION_CHANGED');
    const previous = (await db.query('SELECT "previousPublicationId" FROM "ClubRealSeasonPublication" WHERE id=$1 AND "clubId"=$2 AND season=$3', [expected, clubId, season])).rows[0];
    if (!previous)
        throw Error('REAL_SEASON_RECEIPT_MISSING');
    await db.query('UPDATE "ClubRealSeasonCurrent" SET "publicationId"=$3,revision=revision+1 WHERE "clubId"=$1 AND season=$2', [clubId, season, previous.previousPublicationId]);
    await db.query('COMMIT');
    return { publicationId: previous.previousPublicationId, revision: revision + 1, rootBaseline };
}
catch (e) {
    await rollbackPreservingPrimary(db, e);
    throw e;
} }
