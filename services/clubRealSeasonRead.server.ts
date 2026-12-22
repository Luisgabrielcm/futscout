import 'server-only';
import { prisma } from '../lib/prisma';
import { realCompetitionLeagueForClub } from '../lib/clubCompetitionIdentity';
import { getBrandAssetsForEntities } from './brandAssetReadService';
import { missingClubCompetitionTable, readPublishedClubCompetition } from './clubCompetitionProjection';
import { readClubRealSeason } from './clubRealSeasonProjection';
import type { VerifiedClubCompetition } from '../lib/clubRealSeason';
/** Only persisted, identity-checked snapshots. Neither this reader nor rendering imports an API collector. */
export async function getClubRealCompetitions(leagueId: string, clubId: string, apiTeamId: number | null) {
    if (!apiTeamId)
        return { primary: null, competitions: [] as VerifiedClubCompetition[] };
    try {
        const result = await prisma.$transaction(async (tx) => {
            const realLeagueId = realCompetitionLeagueForClub(clubId, apiTeamId, leagueId);
            const now = new Date();
            const selected = await readPublishedClubCompetition(tx, realLeagueId, clubId, apiTeamId, now);
            if (!selected)
                return { primary: null, competitions: [] as VerifiedClubCompetition[] };
            const { publicationId, clubBinding, ...base } = selected;
            const primary: VerifiedClubCompetition = { providerLeagueId: base.providerLeagueId, season: base.season, name: base.league.name, type: 'League', final: base.final, fetchedAt: base.fetchedAt, fixtures: base.fixtures, standings: base.groups, edition: base.edition, snapshotId: 'legacy:' + publicationId, withheld: 0 };
            let extras: VerifiedClubCompetition[] = [];
            const schema = process.env.FUTSCOUT_PREVIEW_SCHEMA === 'squad1199_release_20261211' ? 'squad1199_release_20261211' : 'public', ref = `"${schema}"."ClubRealSeasonCurrent"`, present = await tx.$queryRaw<{
                table: string | null;
            }[]> `SELECT to_regclass(${ref})::text AS table`;
            if (present[0]?.table)
                extras = await readClubRealSeason(tx, clubBinding, base.season, publicationId, now);
            return { primary: base, competitions: [primary, ...extras.filter(e => e.providerLeagueId !== base.providerLeagueId)] };
        }, { isolationLevel: 'RepeatableRead', maxWait: 5000, timeout: 12000 });
        if (!result.primary)
            return result;
        const assets = await getBrandAssetsForEntities({ leagueIds: [result.primary.league.id] });
        return { ...result, primary: { ...result.primary, league: { ...result.primary.league, asset: assets.leagues.get(result.primary.league.id) ?? null } } };
    }
    catch (e) {
        if (missingClubCompetitionTable(e))
            return { primary: null, competitions: [] as VerifiedClubCompetition[] };
        throw e;
    }
}
