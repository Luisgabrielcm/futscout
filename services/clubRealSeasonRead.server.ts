import { projectPublicRead, publicReadTemporalDeadline } from './publicReadProjection.server'
import {competitionGameBrand} from '../lib/competitionVisualBindings'
import { competitionSourceIdentityEntity } from '../lib/clubHistoricalCompetition';
import { competitionVisualCandidates, competitionVisualTeamIds, verifiedCompetitionVisualClubs } from '../lib/clubCompetitionVisualIdentity';
import {realTeamProviderId,hasRealTeamAdmission} from '../lib/clubRealTeamIdentity';
import 'server-only';
import { prisma } from '../lib/prisma';
import { realCompetitionLeagueForClub } from '../lib/clubCompetitionIdentity';
import { getBrandAssetsForEntities } from './brandAssetReadService';
import { missingClubCompetitionTable, readPublishedClubCompetition } from './clubCompetitionProjection';
import { readClubRealSeason } from './clubRealSeasonProjection';
import type { VerifiedClubCompetition } from '../lib/clubRealSeason';
/** Only persisted, identity-checked snapshots. Neither this reader nor rendering imports an API collector. */
export async function getClubRealCompetitions(leagueId: string, clubId: string, apiTeamId: number | null, context: 'GAME' | 'REAL' = 'GAME') {
  return projectPublicRead('competition:season',[leagueId,clubId,apiTeamId,context,new Date().toISOString().slice(0,16)],()=>uncachedgetClubRealCompetitions(leagueId,clubId,apiTeamId,context),publicReadTemporalDeadline)
}

async function uncachedgetClubRealCompetitions(leagueId: string, clubId: string, apiTeamId: number | null, context: 'GAME' | 'REAL') {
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
        const providerTeamIds = competitionVisualTeamIds(result.competitions);
        const seasons = [...new Set(result.competitions.map(competition => competition.season))];
        const reviewed = competitionVisualCandidates(providerTeamIds, seasons);
        const identities = await prisma.brandAssetIdentity.findMany({ where: { OR: [
            { entityType: 'CLUB', provider: 'api-football', status:'VERIFIED', providerEntityId: { in: providerTeamIds.map(String) } },
            { entityType: 'LEAGUE', provider: 'api-football', providerEntityId: { in: result.competitions.map(competition => String(competition.providerLeagueId)) } },
        ] }, select: { entityType: true, entityId: true, providerEntityId: true, status:true } });
        const registeredLeagueProviders=new Set(identities.filter(row=>row.entityType==='LEAGUE').map(row=>Number(row.providerEntityId)));
        const catalogueClubs = await prisma.club.findMany({ where: { id: { in: [...new Set([...identities.filter(row => row.entityType === 'CLUB').map(row => row.entityId), ...reviewed.map(row => row.member.clubId), ...result.primary.members.map(member => member.clubId)])] } }, select: { id: true, slug: true, externalId: true, apiFootballId: true, leagueId: true, eaImportVisibility:true } });
        const catalogueIds = new Set(catalogueClubs.map(row => row.id));
        const clubIdsByTeam = new Map<number, string>();
        const leagueIdsByProvider = new Map<number, string>([[result.primary.providerLeagueId, competitionSourceIdentityEntity(result.primary.league.id)]]);
        const candidates = new Map<string, Set<string>>();
        for (const identity of identities) {
            if(identity.entityType==='LEAGUE'&&identity.status!=='VERIFIED')continue;
            if (!/^[1-9]\d*$/.test(identity.providerEntityId)) continue;
            const providerId = Number(identity.providerEntityId);
            if (!Number.isSafeInteger(providerId) || (identity.entityType === 'CLUB' && !catalogueIds.has(identity.entityId))) continue;
            const key = `${identity.entityType}:${providerId}`;
            const ids = candidates.get(key) ?? new Set<string>();
            ids.add(identity.entityId); candidates.set(key, ids);
        }
        for (const { teamId, clubId } of [...result.primary.members, ...verifiedCompetitionVisualClubs(providerTeamIds, seasons, catalogueClubs)]) {
            const key = 'CLUB:' + teamId, ids = candidates.get(key) ?? new Set<string>();
            ids.add(clubId); candidates.set(key, ids);
        }
        for (const [key, ids] of candidates) {
            if (ids.size !== 1) continue; // An ambiguous identity keeps the generic fallback.
            const [kind, rawId] = key.split(':'); const providerId = Number(rawId); const [entityId] = ids;
            if (kind === 'CLUB' && !clubIdsByTeam.has(providerId)) clubIdsByTeam.set(providerId, entityId);
            if (kind === 'LEAGUE' && !leagueIdsByProvider.has(providerId)) leagueIdsByProvider.set(providerId, entityId);
        }
        const assets = await getBrandAssetsForEntities({ context, leagueIds: [...new Set(leagueIdsByProvider.values())], clubIds: [...new Set(clubIdsByTeam.values())] });
        const standingsCrests = Object.fromEntries([...clubIdsByTeam].flatMap(([teamId, clubId]) => {
            const asset = assets.clubs.get(clubId);
            return asset ? [[teamId, asset] as const] : [];
        }));
        const clubPaths=Object.fromEntries([...clubIdsByTeam].flatMap(([teamId,id])=>{
            const club=catalogueClubs.find(c=>c.id===id);
            return club?.slug&&club.eaImportVisibility==='PUBLIC'?[[teamId,`/clubes/${encodeURIComponent(club.slug)}?membershipContext=REAL`] as const]:[];
        }));
        return { ...result, competitions: result.competitions.map(competition => ({ ...competition, standingsCrests, clubPaths,
            competitionAsset: assets.leagues.get(leagueIdsByProvider.get(competition.providerLeagueId) ?? '') ?? competitionGameBrand(competition.providerLeagueId,competition.season,context,registeredLeagueProviders.has(competition.providerLeagueId)) ?? undefined })),
            primary: { ...result.primary, league: { ...result.primary.league, asset: assets.leagues.get(leagueIdsByProvider.get(result.primary.providerLeagueId) ?? '') ?? null } } };
    }
    catch (e) {
        if (missingClubCompetitionTable(e))
            return { primary: null, competitions: [] as VerifiedClubCompetition[] };
        throw e;
    }
}
