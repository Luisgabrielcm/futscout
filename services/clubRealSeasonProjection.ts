import type { Prisma } from '../app/generated/prisma/client';
import { competitionHash } from '../lib/clubCompetitionIntegrity';
import { validateClubSeasonPlan, compileRealCompetition, currentRealCompetition, type ClubRealBinding, type ClubSeasonPlan, type RealCompetitionSnapshot, type VerifiedClubCompetition } from '../lib/clubRealSeason';
import { immutableReadCache } from '../lib/immutableReadCache';
import { indexedRealSeasonPolicy, readIndexedClubProjection, type StoredRealSeasonCompetition } from './indexedClubProjection';

const readProjection = immutableReadCache<VerifiedClubCompetition[]>(128);

export async function readClubRealSeason(tx: Prisma.TransactionClient, club: ClubRealBinding, season: number, primaryPublicationId: string, now = new Date()) {
    try {
        const head = await tx.clubRealSeasonCurrent.findUnique({ where: { clubId_season: { clubId: club.id, season } }, select: { publicationId: true, revision: true } });
        if (!head?.publicationId)
            return [];
        const publicationId = head.publicationId;
        const key = JSON.stringify([publicationId, head.revision, season, primaryPublicationId, competitionHash(club)]);
        const projections = await readProjection(key, () => loadClubRealSeason(tx, publicationId, club, season, primaryPublicationId));
        return (projections ?? []).map(projection => currentRealCompetition(projection, now)).filter(projection => projection !== null);
    }
    catch (error) {
        if (error instanceof Error && /^(REAL_|FIXTURE_DATE_DECISION_)/.test(error.message))
            return [];
        throw error;
    }
}

async function loadClubRealSeason(tx: Prisma.TransactionClient, publicationId: string, club: ClubRealBinding, season: number, primaryPublicationId: string) {
        const indexed = await readIndexedClubProjection<{
            primaryPublicationId: string; club: ClubRealBinding; season: number; policy: string; competitions: StoredRealSeasonCompetition[];
        }>(tx, 'real-season-v1', publicationId, club.id);
        if (indexed?.policy === indexedRealSeasonPolicy) {
            if (indexed.primaryPublicationId !== primaryPublicationId || indexed.season !== season ||
                competitionHash(indexed.club) !== competitionHash(club)) return null;
            return indexed.competitions.map(row => ({ ...row, fetchedAt: new Date(row.fetchedAt),
                standingsFetchedAt: row.standingsFetchedAt ? new Date(row.standingsFetchedAt) : undefined,
                fixturesFetchedAt: row.fixturesFetchedAt ? new Date(row.fixturesFetchedAt) : undefined,
            }));
        }
        const publication = await tx.clubRealSeasonPublication.findUnique({ where: { id: publicationId }, select: { id: true, clubId: true, season: true, manifest: true } });
        if (!publication || publication.clubId !== club.id || publication.season !== season)
            return null;
        const manifest = publication.manifest as unknown as ClubSeasonPlan;
        if (!manifest || manifest.primaryPublicationId !== primaryPublicationId || competitionHash(manifest.club) !== competitionHash(club) || !Array.isArray(manifest.snapshots) || publication.id !== 'crsp-' + manifest.contentHash)
            return null;
        const refs = manifest.snapshots;
        if (new Set(refs.map(s => s.id)).size !== refs.length)
            return null;
        const rows = await tx.clubRealCompetitionSnapshot.findMany({ where: { id: { in: refs.map(s => s.id) }, clubId: club.id, season } });
        if (rows.length !== refs.length)
            return null;
        const byId = new Map(rows.map(row => [row.id, row]));
        const snapshots = refs.map(ref => { const row = byId.get(ref.id); if (!row || row.clubId !== ref.clubId || row.season !== ref.season || row.providerLeagueId !== ref.providerLeagueId || row.contentHash !== ref.contentHash)
            throw Error('REAL_SNAPSHOT_REFERENCE_CHANGED'); return { id: row.id, clubId: row.clubId, providerLeagueId: row.providerLeagueId, season: row.season, contentHash: row.contentHash, payload: row.payload as unknown as RealCompetitionSnapshot['payload'] }; });
        const plan = { ...manifest, snapshots };
        validateClubSeasonPlan(plan);
        return snapshots.map(s => compileRealCompetition(s, club));
}
