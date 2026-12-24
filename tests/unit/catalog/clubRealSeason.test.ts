import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareClubSeason, projectRealCompetition, verifyRealCompetitionSnapshot } from '../../../lib/clubRealSeason';
import { competitionHash } from '../../../lib/clubCompetitionIntegrity';
import { SUPER_CUP_2027_DATE_DECISION as decision, assertOfficialFixtureDateSource } from '../../../lib/clubFixtureDateDecision';
import { clubSchedule } from '../../../lib/clubMultiCompetition';
import type { Prisma } from '../../../app/generated/prisma/client';
import type { PoolClient } from 'pg';
import { storeIndexedRealSeason } from '../../../services/indexedClubProjection';
import { readClubRealSeason } from '../../../services/clubRealSeasonProjection';
const club = { id: 'club', slug: 'club', externalId: '1', apiFootballId: 541, leagueId: 'league' }, at = '2026-12-15T15:01:00Z', base = 'cp-' + 'a'.repeat(64);
const metadata = (id = 143) => ({ errors: [], results: 1, paging: { current: 1, total: 1 }, response: [{ league: { id, name: id === 143 ? 'Copa del Rey' : 'Super Cup', type: 'Cup' }, country: { name: 'Spain' }, seasons: [{ year: 2026 }] }] });
const fixture = (id = 1, comp = 143) => ({ fixture: { id, date: '2026-12-17T20:00:00+00:00', timestamp: 1797537600, status: { short: 'NS' } }, league: { id: comp, season: 2026, round: 'Round of 32' }, teams: { home: { id: 548, name: 'Home' }, away: { id: 541, name: 'Away' } }, goals: { home: null, away: null } });
const obs = (fixtures: unknown[], id = 143) => ({ providerLeagueId: id, season: 2026, metadata: metadata(id), fixtures, fetchedAt: at, sourceHash: competitionHash(fixtures) });
const prepare = (fixtures: unknown[]) => prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [obs(fixtures)] });

test('stored club season projections follow the current pointer through publication and rollback', async () => {
    const saved = process.env.FUTSCOUT_INDEXED_CATALOGUE_READS;
    process.env.FUTSCOUT_INDEXED_CATALOGUE_READS = '1';
    try {
        const payloads = new Map<string, { payload: string; payload_digest: string }>();
        const writer = { query: async (_sql: string, values: string[]) => {
            payloads.set(values[1], { payload: values[3], payload_digest: values[4] });
            return { rowCount: 1 };
        } } as unknown as Pick<PoolClient, 'query'>;
        const first = prepare([fixture(71)]).plan;
        const next = prepare([fixture(72)]).plan;
        await storeIndexedRealSeason(writer, first);
        await storeIndexedRealSeason(writer, next);
        let publicationId = `crsp-${first.contentHash}`, revision = 1;
        const tx = {
            clubRealSeasonCurrent: { findUnique: async () => ({ publicationId, revision }) },
            $queryRaw: async (_: TemplateStringsArray, kind: string, id: string, clubId: string) => {
                assert.equal(kind, 'real-season-v1');
                assert.equal(clubId, club.id);
                const payload = payloads.get(id);
                return payload ? [payload] : [];
            },
            clubRealSeasonPublication: { findUnique: async () => { assert.fail('The prepared projection should serve this revision'); } },
        } as unknown as Prisma.TransactionClient;
        const read = (now = new Date(at)) => readClubRealSeason(tx, club, 2026, base, now);
        const previous = await read();
        assert.equal(previous[0].fixtures[0].id, 71);
        assert(previous[0].fetchedAt instanceof Date);
        publicationId = `crsp-${next.contentHash}`; revision++;
        assert.equal((await read())[0].fixtures[0].id, 72);
        publicationId = `crsp-${first.contentHash}`; revision++;
        assert.deepEqual(await read(), previous);
        assert.deepEqual(await read(new Date('2026-12-20')), []);
        assert.deepEqual(await readClubRealSeason(tx, club, 2026, 'cp-' + 'b'.repeat(64), new Date(at)), []);
    } finally {
        if (saved === undefined) delete process.env.FUTSCOUT_INDEXED_CATALOGUE_READS;
        else process.env.FUTSCOUT_INDEXED_CATALOGUE_READS = saved;
    }
});
test('empty or absent cup observations retain published games and their original observation time', () => { const first = prepare([fixture()]).plan; for (const observations of [[], [{ ...obs([]), fetchedAt: '2026-12-16T15:01:00Z' }]]) {
    const next = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations, previous: first.snapshots });
    assert.equal(next.plan.contentHash, first.contentHash);
    assert.equal(next.plan.snapshots[0].payload.fixtures.length, 1);
} });
test('incremental score/status revision is immutable, retains omitted fixtures and is repeatable', () => { const first = prepare([fixture(), fixture(2)]).plan, changed = { ...fixture(), fixture: { ...fixture().fixture, status: { short: 'FT' } }, goals: { home: 2, away: 1 } }; const observation = { ...obs([changed]), fetchedAt: '2026-12-17T23:00:00Z' }; const second = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [observation], previous: first.snapshots }).plan; assert.equal(second.snapshots[0].payload.fixtures.length, 2); assert.notEqual(second.contentHash, first.contentHash); assert.equal((first.snapshots[0].payload.fixtures[0] as ReturnType<typeof fixture>).fixture.status.short, 'NS'); assert.equal(prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [observation], previous: second.snapshots }).plan.contentHash, second.contentHash); });
test('exact frozen Super Cup timestamp gives Spain 20:00 and preserves the provider date', () => { const raw = { ...fixture(1598253, 556), fixture: { id: 1598253, date: decision.expectedApiDate, timestamp: 1801594800, status: { short: 'NS' } } }; assertOfficialFixtureDateSource(raw, { providerLeagueId: 556, season: 2026 }); const p = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [obs([raw], 556)] }).plan; const row = projectRealCompetition(p.snapshots[0], club, new Date(at))!.fixtures[0]; assert.equal(row.date, '2027-02-03T20:00:00+01:00'); assert.equal((row as {
    sourceDate?: string;
}).sourceDate, decision.expectedApiDate); assert.equal((p.snapshots[0].payload.fixtures[0] as typeof raw).fixture.timestamp, 1801594800); assert.equal(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' }).format(new Date(row.date)), '20:00'); });
test('wrong raw timestamp with correct date is retained for review, never displayed; repeated observation is idempotent', () => { const raw = { ...fixture(1598253, 556), fixture: { id: 1598253, date: decision.expectedApiDate, timestamp: 1801594801, status: { short: 'NS' } } }, observation = obs([raw], 556), p = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [observation] }).plan; assert.equal(p.snapshots[0].payload.fixtures.length, 0); assert.equal(p.snapshots[0].payload.withheld.length, 1); assert.equal(projectRealCompetition(p.snapshots[0], club, new Date(at))!.fixtures.length, 0); assert.equal(prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [observation], previous: p.snapshots }).plan.contentHash, p.contentHash); });
test('changed team, season, competition and mutable payload remain blocked', () => { const p = prepare([fixture()]).plan; assert.throws(() => verifyRealCompetitionSnapshot({ ...p.snapshots[0], payload: { ...p.snapshots[0].payload, fixtures: [] } }, club), /INTEGRITY/); assert.throws(() => prepare([{ ...fixture(), teams: { home: { id: 1, name: 'A' }, away: { id: 2, name: 'B' } } }]), /FIXTURES_INVALID/); assert.throws(() => prepare([{ ...fixture(), league: { id: 143, season: 2025 } }]), /FIXTURES_INVALID/); assert.throws(() => prepareClubSeason({ club, season: 2026, primaryPublicationId: base, previous: p.snapshots, observations: [obs([{ ...fixture(), teams: { home: { id: 9, name: 'Another' }, away: { id: 541, name: 'Away' } } }])] }), /IDENTITY_CHANGED/); });
test('unreviewed preseason competitions do not enter a publication', () => { const p = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [{ ...obs([]), providerLeagueId: 667 }] }); assert.equal(p.plan.snapshots.length, 0); assert.equal(p.pending[0].providerLeagueId, 667); });
test('schedule ordering compares instants across official Spanish and provider UTC timestamps', () => { const r = { id: 1, date: '2027-02-03T20:00:00+01:00', homeId: 548, awayId: 541, home: 'A', away: 'B', opponent: 'A', isHome: false, homeGoals: null, awayGoals: null, status: 'NS', round: 'Semi-finals' }, competition = { providerLeagueId: 556, season: 2026, name: 'Cup', type: 'Cup' as const, fetchedAt: new Date(at), fixtures: [{ ...r, id: 2, date: '2027-02-03T19:30:00Z' }, r] }; assert.deepEqual(clubSchedule(541, [competition]).map(x => x.id), [1, 2]); });
test('table and fixture observations keep independent clocks and exact repeatability', () => { const meta = { errors: [], results: 1, paging: { current: 1, total: 1 }, response: [{ league: { id: 2, name: 'UEFA Champions League', type: 'Cup' }, country: { name: 'World' }, seasons: [{ year: 2026 }] }] }, standings = { league: { id: 2, season: 2026, standings: [[{ rank: 1, points: 3, goalsDiff: 1, team: { id: 541, name: 'Club' }, all: { played: 1, win: 1, draw: 0, lose: 0, goals: { for: 1, against: 0 } } }]] } }, observation = { providerLeagueId: 2, season: 2026, metadata: meta, fixtures: [fixture(1, 2)], standings, standingsFetchedAt: '2026-12-15T15:26:00Z', fetchedAt: at, sourceHash: competitionHash(standings) }, first = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [observation] }).plan; assert.equal(prepareClubSeason({ club, season: 2026, primaryPublicationId: base, previous: first.snapshots, observations: [observation] }).plan.contentHash, first.contentHash); const updated = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, previous: first.snapshots, observations: [{ ...observation, standings: undefined, standingsFetchedAt: undefined, fetchedAt: '2026-12-15T15:10:00Z' }] }).plan; assert.equal(updated.snapshots[0].payload.standingsFetchedAt, observation.standingsFetchedAt); assert.equal(projectRealCompetition(updated.snapshots[0], club, new Date('2026-12-15T15:30:00Z'))!.standingsFetchedAt!.toISOString(), '2026-12-15T15:26:00.000Z'); });
test('a later source correction resolves current withholding without erasing its historical snapshot', () => { const raw = { ...fixture(1598253, 556), fixture: { id: 1598253, date: decision.expectedApiDate, timestamp: 1801594801, status: { short: 'NS' } } }, first = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [obs([raw], 556)] }).plan, correct = { ...raw, fixture: { ...raw.fixture, timestamp: 1801594800 } }, next = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, previous: first.snapshots, observations: [{ ...obs([correct], 556), fetchedAt: '2026-12-15T15:02:00Z' }] }).plan; assert.equal(next.snapshots[0].payload.fixtures.length, 1); assert.equal(next.snapshots[0].payload.withheld.length, 0); assert.equal(first.snapshots[0].payload.withheld.length, 1); });
test('a changed ID for the exact reviewed tie is withheld; another semifinal never receives its date override', () => { const row = (id: number, home: number, away: number) => ({ ...fixture(id, 556), fixture: { id, date: decision.expectedApiDate, timestamp: 1801594800, status: { short: 'NS' } }, teams: { home: { id: home, name: 'Home' }, away: { id: away, name: 'Away' } } }), changed = prepareClubSeason({ club, season: 2026, primaryPublicationId: base, observations: [obs([row(1598254, 548, 541)], 556)] }).plan; assert.equal(changed.snapshots[0].payload.fixtures.length, 0); assert.equal(changed.snapshots[0].payload.withheld.length, 1); const otherClub = { ...club, apiFootballId: 529 }, other = prepareClubSeason({ club: otherClub, season: 2026, primaryPublicationId: base, observations: [obs([row(1598252, 529, 530)], 556)] }).plan, projected = projectRealCompetition(other.snapshots[0], otherClub, new Date(at))!.fixtures[0]; assert.equal(projected.date, decision.expectedApiDate); assert.equal('sourceDate' in projected, false); });
