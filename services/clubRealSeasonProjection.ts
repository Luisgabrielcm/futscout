import type { Prisma } from '../app/generated/prisma/client';
import { competitionHash } from '../lib/clubCompetitionIntegrity';
import { validateClubSeasonPlan, projectRealCompetition, type ClubRealBinding, type ClubSeasonPlan, type RealCompetitionSnapshot } from '../lib/clubRealSeason';
export async function readClubRealSeason(tx: Prisma.TransactionClient, club: ClubRealBinding, season: number, primaryPublicationId: string, now = new Date()) {
    try {
        const head = await tx.clubRealSeasonCurrent.findUnique({ where: { clubId_season: { clubId: club.id, season } } });
        if (!head?.publicationId)
            return [];
        const publication = await tx.clubRealSeasonPublication.findUnique({ where: { id: head.publicationId } });
        if (!publication || publication.clubId !== club.id || publication.season !== season)
            return [];
        const manifest = publication.manifest as unknown as ClubSeasonPlan;
        if (!manifest || manifest.primaryPublicationId !== primaryPublicationId || competitionHash(manifest.club) !== competitionHash(club) || !Array.isArray(manifest.snapshots) || publication.id !== 'crsp-' + manifest.contentHash)
            return [];
        const refs = manifest.snapshots;
        if (new Set(refs.map(s => s.id)).size !== refs.length)
            return [];
        const rows = await tx.clubRealCompetitionSnapshot.findMany({ where: { id: { in: refs.map(s => s.id) }, clubId: club.id, season } });
        if (rows.length !== refs.length)
            return [];
        const snapshots = refs.map(ref => { const row = rows.find(r => r.id === ref.id)!; if (row.clubId !== ref.clubId || row.season !== ref.season || row.providerLeagueId !== ref.providerLeagueId || row.contentHash !== ref.contentHash)
            throw Error('REAL_SNAPSHOT_REFERENCE_CHANGED'); return { id: row.id, clubId: row.clubId, providerLeagueId: row.providerLeagueId, season: row.season, contentHash: row.contentHash, payload: row.payload as unknown as RealCompetitionSnapshot['payload'] }; });
        const plan = { ...manifest, snapshots };
        validateClubSeasonPlan(plan);
        return snapshots.map(s => projectRealCompetition(s, club, now)).filter(s => s !== null);
    }
    catch (error) {
        if (error instanceof Error && /^(REAL_|FIXTURE_DATE_DECISION_)/.test(error.message))
            return [];
        throw error;
    }
}
