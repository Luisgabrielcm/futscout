import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadCatalogModule } from '../../helpers/loadCatalogModule';
import * as multi from '../../../lib/clubMultiCompetition';
import { standingZone } from '../../../lib/clubStandingZones';
import type { VerifiedClubCompetition } from '../../../lib/clubRealSeason';
const css = { __esModule: true, default: new Proxy({}, { get: (_, k) => String(k) }) };
const legacy = loadCatalogModule<typeof import('../../../app/components/ClubRealCompetition')>('app/components/ClubRealCompetition.tsx', { './ClubRealCompetition.module.css': css, '../../lib/clubStandingZones': { standingZone }, './ClubBadge': { __esModule: true, default: () => null } });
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
    assert.match(row(10), /2–2/);
    assert.match(row(11), locale === 'pt' ? /Adiada/ : /Postponed/);
    assert.match(row(12), locale === 'pt' ? /Cancelada/ : /Cancelled/);
    for (const id of [11, 12]) {
      assert.match(row(id), /—/);
      assert.doesNotMatch(row(id), /7–8|8–7/);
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
    if (id === 12) assert.match(row, /2–1/);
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
