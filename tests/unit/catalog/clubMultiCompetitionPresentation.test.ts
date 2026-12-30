import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadCatalogModule } from '../../helpers/loadCatalogModule';
import * as multi from '../../../lib/clubMultiCompetition';
import { standingZone, standingZoneStage } from '../../../lib/clubStandingZones';
import type { VerifiedClubCompetition } from '../../../lib/clubRealSeason';
const css = { __esModule: true, default: new Proxy({}, { get: (_, k) => String(k) }) };
const legacy = loadCatalogModule<typeof import('../../../app/components/ClubRealCompetition')>('app/components/ClubRealCompetition.tsx', { './ClubRealCompetition.module.css': css, '../../lib/clubStandingZones': { standingZone, standingZoneStage }, './ClubBadge': { __esModule: true, default: () => null } });
const badge = ({ name, asset }: { name: string; asset?: unknown }) => createElement('span', { 'data-crest': asset ? 'approved' : 'generic' }, name);
const logo = ({ name, asset }: { name: string; asset?: unknown }) => createElement('span', { 'data-logo': asset ? 'approved' : 'generic' }, name);
const ui = loadCatalogModule<typeof import('../../../app/components/ClubMultiCompetition')>('app/components/ClubMultiCompetition.tsx', { './ClubRealCompetition.module.css': css, './ClubRealCompetition': legacy, '../../lib/clubMultiCompetition': multi,
  './ClubBadge': { __esModule: true, default: badge }, './LeagueLogo': { __esModule: true, default: logo } });
const cup: VerifiedClubCompetition = { providerLeagueId: 556, season: 2026, name: 'Super Cup', type: 'Cup', edition: '2027', snapshotId: 'snap', withheld: 0, fetchedAt: new Date('2026-12-15T15:01:00Z'), fixtures: [{ id: 1598253, date: '2027-02-03T20:00:00+01:00', sourceDate: '2027-02-02T19:00:00+00:00', homeId: 548, awayId: 541, home: 'Real Sociedad', away: 'Real Madrid', opponent: 'Real Sociedad', isHome: false, homeGoals: null, awayGoals: null, status: 'NS', round: 'Semi-finals' } as VerifiedClubCompetition['fixtures'][number]] };
for (const locale of ['pt', 'en'] as const)
    test(`${locale}: official Spain date, source-year separation, native selector and no inferred qualification`, () => { const html = renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, { locale, competitions: [cup], teamId: 541 })); assert.match(html, /2027-02-03T20:00:00\+01:00/); assert.match(html, locale === 'pt' ? /20:00 Espanha/ : /8:00 PM Spain/); assert.match(html, /Super Cup/); assert.match(html, /1598253/); assert.doesNotMatch(html, /2027-02-02/); const select = renderToStaticMarkup(createElement(ui.ClubCompetitionSelector, { locale, competitions: [cup], path: `/${locale}/clubes/real-madrid`, selected: '556' })); assert.match(select, /name="competition"/); assert.match(select, /Super Cup · 2027/); assert.doesNotMatch(select, /2026\/27/); const stage = renderToStaticMarkup(createElement(ui.ClubSelectedCompetition, { locale, competition: cup, teamId: 541 })); assert.match(stage, locale === 'pt' ? /Próximo confronto conhecido/ : /Next known fixture/); assert.doesNotMatch(stage, /qualified|classificado|eliminado/i); });
test('completed knockout with no new tie remains only the last reported stage; missing data does not select another table', () => { const done = { ...cup, fixtures: cup.fixtures.map(f => ({ ...f, status: 'FT', homeGoals: 2, awayGoals: 0 })) }; const html = renderToStaticMarkup(createElement(ui.ClubSelectedCompetition, { locale: 'pt', competition: done, teamId: 541 })); assert.match(html, /Última fase registrada/); assert.doesNotMatch(html, /Próximo|classificado|eliminado/); assert.match(renderToStaticMarkup(createElement(ui.ClubSelectedCompetition, { locale: 'en', competition: undefined, teamId: 541 })), /not available/); assert.doesNotMatch(renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, { locale: 'en', competitions: [], teamId: 541 })), /<table/); });

for (const locale of ['pt', 'en'] as const) {
  test(`${locale}: preserves draws and hides scores for postponed and cancelled matches`, () => {
    const example = cup.fixtures[0];
    const fixtures = [
      { ...example, id: 10, status: 'FT', homeGoals: 2, awayGoals: 2 },
      { ...example, id: 11, status: 'PST', homeGoals: 7, awayGoals: 8 },
      { ...example, id: 12, status: 'CANC', homeGoals: 7, awayGoals: 8 },
    ];
    const html = renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, {
      locale, competitions: [{ ...cup, fixtures }], teamId: 541,
    }));
    const row = (id: number) => html.match(new RegExp('<tr[^>]*data-fixture-id="' + id + '"[^>]*>.*?</tr>'))?.[0] ?? '';
    assert.match(row(10), /Real Sociedad<\/span><\/span><span[^>]*>2 × 2<\/span><span[^>]*>.*Real Madrid/);
    assert.match(row(11), locale === 'pt' ? /Adiada/ : /Postponed/);
    assert.match(row(12), locale === 'pt' ? /Cancelada/ : /Cancelled/);
    for (const id of [11, 12]) {
      assert.match(row(id), /Real Sociedad<\/span><\/span><span[^>]*>×<\/span><span[^>]*>.*Real Madrid/);
      assert.doesNotMatch(row(id), /7 × 8|8 × 7/);
    }
  });
}


for (const locale of ["pt", "en"] as const) {
  test(locale + ": a closed league does not hide a confirmed cup fixture", () => {
    const final = { ...cup, providerLeagueId: 140, type: "League" as const, final: true }
    const empty = renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, { locale, competitions: [final], teamId: 541 }))
    assert.match(empty, locale === "pt" ? /Próximos jogos ainda não divulgados/ : /Upcoming fixtures have not been announced yet/)
    assert.doesNotMatch(empty, /data-fixture-id/)
    const mixed = renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, { locale, competitions: [final, cup], teamId: 541 }))
    assert.match(mixed, /data-fixture-id="1598253"/)
    assert.doesNotMatch(mixed, /data-competition="140"/)
  })
}

for (const locale of ['pt', 'en'] as const) test(`${locale}: upcoming fixtures are primary and previous results stay collapsed with both club names and badges`, () => {
  const example = cup.fixtures[0];
  const fixtures = [
    { ...example, id: 12, date: '2026-09-01T12:00:00Z', homeId: 50, awayId: 541, home: 'Bournemouth', away: 'Real Madrid', opponent: 'Bournemouth', isHome: false, status: 'FT', homeGoals: 2, awayGoals: 1 },
    { ...example, id: 13, date: '2027-02-04T12:00:00Z', homeId: 541, awayId: 50, home: 'Real Madrid', away: 'Bournemouth', opponent: 'Bournemouth', isHome: true, status: 'NS', homeGoals: null, awayGoals: null },
  ];
  const html = renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, { locale, teamId: 541, competitions: [{ ...cup, fixtures,
    standingsCrests: { 541: {} as never }, competitionAsset: {} as never }] }));
  assert.doesNotMatch(html, /Todas as competições confirmadas|All confirmed competitions|Atualização por competição|Updates by competition/);
  assert.match(html, /<details[^>]*><summary>[^<]*\(1\)<\/summary>/);
  assert.ok(html.indexOf('data-fixture-id="13"') < html.indexOf('data-fixture-id="12"'));
  assert.match(html, /data-logo="approved"/);
  assert.match(html, /data-crest="approved"/);
  assert.match(html, /data-crest="generic"/);
  for (const id of [12, 13]) {
    const row = html.match(new RegExp('<tr[^>]*data-fixture-id="' + id + '"[^>]*>.*?</tr>'))?.[0] ?? '';
    assert.match(row, /Bournemouth/);
    assert.match(row, /Real Madrid/);
    if (id === 12) assert.match(row, /Bournemouth<\/span><\/span><span[^>]*>2 × 1<\/span><span[^>]*>.*Real Madrid/);
    else assert.match(row, /Real Madrid<\/span><\/span><span[^>]*>×<\/span><span[^>]*>.*Bournemouth/);
    assert.doesNotMatch(row, /<th[^>]*>Placar<\/th>|<th[^>]*>Score<\/th>/);
  }
});
test('when only completed and cancelled games remain, the next-fixture message precedes the collapsed history', () => {
  const fixture = cup.fixtures[0];
  const html = renderToStaticMarkup(createElement(ui.ClubAggregateCalendar, { locale: 'pt', teamId: 541,
    competitions: [{ ...cup, fixtures: [{ ...fixture, status: 'FT', homeGoals: 1, awayGoals: 2 },
      { ...fixture, id: 1598254, status: 'CANC', homeGoals: null, awayGoals: null }] }] }));
  assert.match(html, /Próximos jogos ainda não divulgados/);
  assert.match(html, /<details[^>]*><summary>Resultados anteriores e partidas canceladas \(2\)<\/summary>/);
  assert.doesNotMatch(html, /<details[^>]*open=/);
  assert.ok(html.indexOf('Próximos jogos ainda não divulgados') < html.indexOf('<details'));
});

for (const locale of ['pt', 'en'] as const) test(`${locale}: final standings retain edition and actual collection date`, () => {
  const b = { ...cup, providerLeagueId: 103, type: 'League' as const, edition: '2026', final: true, standings: [{ label: 'Regular Season', rows: [{ teamId: 541, team: 'Verified', rank: 1, played: 30, wins: 20, draws: 5, losses: 5, goalsFor: 60, goalsAgainst: 25, goalDifference: 35, points: 65 }] }], standingsFetchedAt: new Date('2026-12-15T15:01:00Z') };
  const html = renderToStaticMarkup(createElement(ui.ClubSelectedCompetition, { locale, competition: b, teamId: 541 }));
  assert.match(html, locale === 'pt' ? /Classificação final/ : /Final standings/);
  assert.match(html, /2026/);
  assert.match(html, locale === 'pt' ? /15\/12\/2026/ : /12\/15\/26/);
  assert.doesNotMatch(html, /Dados do futebol real|Real football data/);
});

for (const locale of ['pt','en'] as const) test(`${locale}: closed editions keep completed history but never advertise residual scheduled fixtures`,()=>{
  const ex=cup.fixtures[0];
  const html=renderToStaticMarkup(createElement(ui.ClubAggregateCalendar,{locale,teamId:541,competitions:[{...cup,final:true,fixtures:[{...ex,id:100,status:'FT',homeGoals:1,awayGoals:3},{...ex,id:101,status:'NS'}]}]}));
  assert.match(html,/data-fixture-id="100"/); assert.doesNotMatch(html,/data-fixture-id="101"/);
  assert.match(html,locale==='pt'?/Próximos jogos ainda não divulgados/:/Upcoming fixtures have not been announced yet/);
  assert.match(html,/<details[^>]*><summary>/);assert.doesNotMatch(html,/<details[^>]*open/);
});

test('calendar asset reader admits only unambiguous verified public identities by provider ID', async()=>{
  let requested: {clubIds:string[];leagueIds:string[]};
  const known={id:'known',slug:'known',externalId:'1',apiFootballId:541,leagueId:'primary'};
  const identities=[{entityType:'CLUB',entityId:'opponent',providerEntityId:'50'},{entityType:'CLUB',entityId:'ambiguous-a',providerEntityId:'60'},{entityType:'CLUB',entityId:'ambiguous-b',providerEntityId:'60'},{entityType:'CLUB',entityId:'hidden',providerEntityId:'70'},{entityType:'LEAGUE',entityId:'cup',providerEntityId:'556'}].map(row=>({...row,status:'VERIFIED'}));
  const prisma={$transaction:async(fn:(tx:unknown)=>unknown)=>fn({club:{findUnique:async()=>({...known,eaImportVisibility:'PUBLIC'})},$queryRaw:async()=>[{table:'present'}]}),brandAssetIdentity:{findMany:async()=>identities},club:{findMany:async()=>['opponent','ambiguous-a','ambiguous-b'].map(id=>({id}))}};
  const asset={entityId:'approved',status:'ACTIVE'};
  const reader=loadCatalogModule<typeof import('../../../services/clubRealSeasonRead.server')>('services/clubRealSeasonRead.server.ts',{'server-only':{},'../lib/prisma':{prisma},'../lib/clubRealTeamIdentity':{hasRealTeamAdmission:()=>false,realTeamProviderId:()=>541},'../lib/clubCompetitionIdentity':{realCompetitionLeagueForClub:()=> 'primary'},'./clubCompetitionProjection':{readPublishedClubCompetition:async()=>({publicationId:'pub',clubBinding:known,members:[{clubId:'known',teamId:541}],providerLeagueId:39,season:2026,league:{id:'primary'},fixtures:[],groups:[],fetchedAt:new Date()})},'./clubRealSeasonProjection':{readClubRealSeason:async()=>[{...cup,fixtures:[cup.fixtures[0],{...cup.fixtures[0],id:2,homeId:50},{...cup.fixtures[0],id:3,homeId:60},{...cup.fixtures[0],id:4,homeId:70}]}]},'./brandAssetReadService':{getBrandAssetsForEntities:async(input:{clubIds:string[];leagueIds:string[]})=>{requested=input;return{clubs:new Map([['known',asset],['opponent',asset]]),leagues:new Map([['cup',asset]])}}}},{process:{env:{}}});
  const result=await reader.getClubRealCompetitions('primary','known',541);
  assert.deepEqual(JSON.parse(JSON.stringify(requested!)),{context:'GAME',leagueIds:['primary','cup'],clubIds:['opponent','known']});
  assert.deepEqual(Object.keys(result.competitions[1].standingsCrests!),['50','541']);
  assert.equal(result.competitions[1].competitionAsset,asset);
});
