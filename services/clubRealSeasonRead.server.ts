import { projectPublicRead, publicReadTemporalDeadline } from './publicReadProjection.server'
import {realTeamProviderId,hasRealTeamAdmission} from '../lib/clubRealTeamIdentity';
import 'server-only';
import { prisma } from '../lib/prisma';
import { realCompetitionLeagueForClub } from '../lib/clubCompetitionIdentity';
import { getBrandAssetsForEntities } from './brandAssetReadService';
import { missingClubCompetitionTable, readPublishedClubCompetition } from './clubCompetitionProjection';
import { readClubRealSeason } from './clubRealSeasonProjection';
import type { VerifiedClubCompetition } from '../lib/clubRealSeason';
/** Only persisted, identity-checked snapshots. Neither this reader nor rendering imports an API collector. */
export async function getClubRealCompetitions(leagueId: string, clubId: string, apiTeamId: number | null) {
  return projectPublicRead('competition:season',[leagueId,clubId,apiTeamId,new Date().toISOString().slice(0,16)],()=>uncachedgetClubRealCompetitions(leagueId,clubId,apiTeamId),publicReadTemporalDeadline)
}

async function uncachedgetClubRealCompetitions(leagueId: string, clubId: string, apiTeamId: number | null) {
    if (!apiTeamId && !hasRealTeamAdmission(clubId))
        return { primary: null, competitions: [] as VerifiedClubCompetition[] };
    try {
        const result = await prisma.$transaction(async (tx) => {
            const catalogueClub = await tx.club.findUnique({where:{id:clubId},select:{id:true,slug:true,externalId:true,apiFootballId:true,leagueId:true,eaImportVisibility:true}});
            if (!catalogueClub || catalogueClub.eaImportVisibility !== 'PUBLIC' || catalogueClub.leagueId !== leagueId || catalogueClub.apiFootballId !== apiTeamId) return {primary:null,competitions:[] as VerifiedClubCompetition[]};
            const realTeamId = realTeamProviderId(catalogueClub);
            if (!realTeamId) return {primary:null,competitions:[] as VerifiedClubCompetition[]};
            const realLeagueId = realCompetitionLeagueForClub(clubId, realTeamId, leagueId);
            const now = new Date();
            const selected = await readPublishedClubCompetition(tx, realLeagueId, clubId, realTeamId, now);
            if (!selected)
                return { primary: null, competitions: [] as VerifiedClubCompetition[] };
            const { publicationId, clubBinding, members, ...base } = selected;
            const primary: VerifiedClubCompetition = { providerLeagueId: base.providerLeagueId, season: base.season, name: base.league.name, type: 'League', final: base.final, fetchedAt: base.fetchedAt, fixtures: base.fixtures, standings: base.groups, edition: base.edition, snapshotId: 'legacy:' + publicationId, withheld: 0 };
            let extras: VerifiedClubCompetition[] = [];
            const schema = process.env.FUTSCOUT_PREVIEW_SCHEMA === 'squad1199_release_20261211' ? 'squad1199_release_20261211' : 'public', ref = `"${schema}"."ClubRealSeasonCurrent"`, present = await tx.$queryRaw<{
                table: string | null;
            }[]> `SELECT to_regclass(${ref})::text AS table`;
            if (present[0]?.table)
                extras = await readClubRealSeason(tx, clubBinding, base.season, publicationId, now);
            return { primary: { ...base, members }, competitions: [primary, ...extras.filter(e => e.providerLeagueId !== base.providerLeagueId)] };
        }, { isolationLevel: 'RepeatableRead', maxWait: 5000, timeout: 12000 });
        if (!result.primary)
            return result;
        const assets = await getBrandAssetsForEntities({ context: 'GAME', leagueIds: [result.primary.league.id], clubIds: result.primary.members.map(member => member.clubId) });
        const standingsCrests = Object.fromEntries(result.primary.members.flatMap(member => {
            const asset = assets.clubs.get(member.clubId);
            return asset ? [[member.teamId, asset] as const] : [];
        }));
        return { ...result, competitions: result.competitions.map((competition, index) => index === 0 ? { ...competition, standingsCrests } : competition),
            primary: { ...result.primary, league: { ...result.primary.league, asset: assets.leagues.get(result.primary.league.id) ?? null } } };
    }
    catch (e) {
        if (missingClubCompetitionTable(e))
            return { primary: null, competitions: [] as VerifiedClubCompetition[] };
        throw e;
    }
}
