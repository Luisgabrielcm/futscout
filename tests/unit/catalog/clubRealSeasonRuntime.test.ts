import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCatalogModule } from '../../helpers/loadCatalogModule';
const binding = { id: 'club', slug: 'club', externalId: '1', apiFootballId: 541, leagueId: 'league' };

test('standings-only opponents resolve through central verified identities and preserve the requested context', async () => {
  let identityRequest: unknown, assetRequest: unknown;
  const asset = { entityId: 'other-league-club', status: 'ACTIVE' };
  const reader = loadCatalogModule<typeof import('../../../services/clubRealSeasonRead.server')>('services/clubRealSeasonRead.server.ts', {
    'server-only': {}, '../lib/prisma': { prisma: {
      $transaction: async (fn: (tx: unknown) => unknown) => fn({ club: { findUnique: async () => ({ ...binding, eaImportVisibility: 'PUBLIC' }) }, $queryRaw: async () => [{ table: null }] }),
      brandAssetIdentity: { findMany: async (query: unknown) => { identityRequest = query; return [{ entityType: 'CLUB', entityId: 'other-league-club', providerEntityId: '50' }] } },
      club: { findMany: async () => [{ id: 'other-league-club', slug: 'other', externalId: '2', apiFootballId: 50, leagueId: 'different-domestic-league' }] },
    } },
    '../lib/clubRealTeamIdentity': { hasRealTeamAdmission: () => false, realTeamProviderId: () => 541 },
    '../lib/clubCompetitionIdentity': { realCompetitionLeagueForClub: () => 'league' },
    './brandAssetReadService': { getBrandAssetsForEntities: async (query: unknown) => { assetRequest = query; return { clubs: new Map([['other-league-club', asset]]), leagues: new Map() } } },
    './clubCompetitionProjection': { readPublishedClubCompetition: async () => ({ publicationId: 'pub', clubBinding: binding, members: [{ clubId: binding.id, teamId: 541 }], providerLeagueId: 140, season: 2026, league: { id: 'league', name: 'League' }, fixtures: [], groups: [{ rows: [{ teamId: 541 }, { teamId: 50 }] }], fetchedAt: new Date() }) },
    './clubRealSeasonProjection': { readClubRealSeason: async () => [] },
  }, { process: { env: {} } });
  const result = await reader.getClubRealCompetitions('league', 'club', 541, 'REAL');
  assert.ok(JSON.stringify(identityRequest).includes('"50"'));
  assert.equal((assetRequest as { context: string }).context, 'REAL');
  assert.deepEqual(JSON.parse(JSON.stringify(result.competitions[0].standingsCrests)), { '50': asset });
});
test('runtime reader passes only the exact identity fields, excluding DB projection/presentation metadata', async () => { let received: unknown, transactions = 0; const tx = { club:{findUnique:async()=>({...binding,eaImportVisibility:'PUBLIC'})}, $queryRaw: async () => [{ table: 'ClubRealSeasonCurrent' }] }, prisma = { brandAssetIdentity:{findMany:async()=>[]}, club:{findMany:async()=>[]}, $transaction: async (fn: (tx: unknown) => unknown) => { transactions++; return fn(tx); } }, runtimeReader = loadCatalogModule<typeof import('../../../services/clubRealSeasonRead.server')>('services/clubRealSeasonRead.server.ts', { 'server-only': {}, '../lib/prisma': { prisma }, '../lib/clubRealTeamIdentity':{hasRealTeamAdmission:()=>false,realTeamProviderId:(club:{apiFootballId:number|null})=>club.apiFootballId}, '../lib/clubCompetitionIdentity': { realCompetitionLeagueForClub: () => 'league' }, './brandAssetReadService': { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) }, './clubCompetitionProjection': { readPublishedClubCompetition: async () => ({ members:[{clubId:binding.id,teamId:541}],publicationId: 'cp-'+'a'.repeat(64), clubBinding: binding, providerLeagueId: 140, season: 2026, league: { id: 'league', name: 'LaLiga', slug: 'league', country: 'Spain' }, fetchedAt: new Date('2026-12-15T15:01:00Z'), fixtures: [], groups: [] }) }, './clubRealSeasonProjection': { readClubRealSeason: async (_tx: unknown, club: unknown) => { received = club; return []; } } }, { process: { env: {} } }); const result = await runtimeReader.getClubRealCompetitions('league', 'club', 541); assert.deepEqual(JSON.parse(JSON.stringify(received)), binding); assert.equal(result.competitions.length, 1); assert.equal(transactions, 1); await runtimeReader.getClubRealCompetitions('league', 'club', null); assert.equal(transactions, 1); });

test('before the additive migration the runtime keeps the legacy league readable without querying missing models',async()=>{let extraReads=0;const tx={club:{findUnique:async()=>({...binding,eaImportVisibility:'PUBLIC'})},$queryRaw:async()=>[{table:null}]},prisma={brandAssetIdentity:{findMany:async()=>[]},club:{findMany:async()=>[]},$transaction:async(fn:(tx:unknown)=>unknown)=>fn(tx)},reader=loadCatalogModule<typeof import('../../../services/clubRealSeasonRead.server')>('services/clubRealSeasonRead.server.ts',{'server-only':{},'../lib/prisma':{prisma},'../lib/clubRealTeamIdentity':{hasRealTeamAdmission:()=>false,realTeamProviderId:(club:{apiFootballId:number|null})=>club.apiFootballId}, '../lib/clubCompetitionIdentity':{realCompetitionLeagueForClub:()=> 'league'},'./brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map(),leagues:new Map()})},'./clubCompetitionProjection':{readPublishedClubCompetition:async()=>({members:[{clubId:binding.id,teamId:541}],publicationId:'cp-'+'a'.repeat(64),clubBinding:binding,providerLeagueId:140,season:2026,league:{id:'league',name:'LaLiga',slug:'league',country:'Spain'},fetchedAt:new Date('2026-12-15T15:01:00Z'),fixtures:[],groups:[]})},'./clubRealSeasonProjection':{readClubRealSeason:async()=>{extraReads++;throw Error('MISSING_MODEL_SHOULD_NOT_BE_READ')}}},{process:{env:{}}});const result=await reader.getClubRealCompetitions('league','club',541);assert.equal(result.competitions.length,1);assert.equal(result.competitions[0].providerLeagueId,140);assert.equal(extraReads,0)})

test('standings crests join verified manifest IDs to authorized local assets, never names', async () => {
  let requested: unknown;
  const asset = { entityId:'verified-club', status:'ACTIVE' };
  const reader = loadCatalogModule<typeof import('../../../services/clubRealSeasonRead.server')>('services/clubRealSeasonRead.server.ts', {
    'server-only':{}, '../lib/prisma': { prisma: { brandAssetIdentity:{findMany:async()=>[]}, club:{findMany:async()=>[]}, $transaction: async (fn:(tx:unknown)=>unknown)=> fn({ club:{findUnique:async()=>({...binding,eaImportVisibility:'PUBLIC'})}, $queryRaw:async()=>[{table:null}] }) } },
    '../lib/clubRealTeamIdentity':{hasRealTeamAdmission:()=>false,realTeamProviderId:()=>541},
    '../lib/clubCompetitionIdentity':{realCompetitionLeagueForClub:()=> 'league'},
    './brandAssetReadService':{ getBrandAssetsForEntities:async(input:unknown)=>{ requested=input; return { clubs:new Map([['verified-club',asset],['not-a-manifest-member',asset]]),leagues:new Map() } } },
    './clubCompetitionProjection':{readPublishedClubCompetition:async()=>({publicationId:'pub',clubBinding:binding,members:[{clubId:'verified-club',teamId:541},{clubId:'no-asset',teamId:542}],providerLeagueId:140,season:2026,league:{id:'league',name:'LaLiga'},fixtures:[],groups:[],fetchedAt:new Date()})},
    './clubRealSeasonProjection':{readClubRealSeason:async()=>[]},
  },{process:{env:{}}});
  const result=await reader.getClubRealCompetitions('league','club',541);
  assert.deepEqual(JSON.parse(JSON.stringify(requested)),{context:'GAME',leagueIds:['league'],clubIds:['verified-club','no-asset']});
  assert.deepEqual(JSON.parse(JSON.stringify(result.competitions[0].standingsCrests)),{'541':asset});
});
