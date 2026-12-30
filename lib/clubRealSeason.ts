import { competitionHash, competitionFresh } from "./clubCompetitionIntegrity";
import { clubSourceResponse } from "./clubCompetitionImport";
import { readFixtureSnapshot, readStandingsSnapshot, type FixtureRow } from "./clubCompetitionSnapshot";
import { realCompetitionIdentity } from "./clubRealCompetitionIdentity";
import { SUPER_CUP_2027_DATE_DECISION, assertOfficialFixtureDateSource, applyOfficialFixtureDate } from "./clubFixtureDateDecision";
import type { ClubCompetition } from "./clubMultiCompetition";
type Raw = Record<string, unknown>;
export type ClubRealBinding = {
    id: string;
    slug: string;
    externalId: string | null;
    apiFootballId: number;
    leagueId: string;
};
export type ClubCompetitionObservation = {
    providerLeagueId: number;
    season: number;
    metadata: unknown;
    fixtures: unknown[];
    standings?: unknown;
    standingsFetchedAt?: string;
    fetchedAt: string;
    sourceHash: string;
};
type Payload = {
    version: 1;
    providerTeamId: number;
    metadata: unknown;
    fixtures: unknown[];
    standings: unknown | null;
    standingsFetchedAt: string | null;
    observations: Record<string, {
        at: string;
        sourceHash: string;
    }>;
    withheld: {
        fixture: unknown;
        reason: string;
    }[];
    fetchedAt: string;
    sourceHash: string;
    datePolicyHash: string;
};
export type RealCompetitionSnapshot = {
    id: string;
    clubId: string;
    providerLeagueId: number;
    season: number;
    contentHash: string;
    payload: Payload;
};
export type ClubSeasonPlan = {
    version: 1;
    club: ClubRealBinding;
    season: number;
    primaryPublicationId: string;
    snapshots: RealCompetitionSnapshot[];
    contentHash: string;
};
export type VerifiedClubCompetition = ClubCompetition & {
    edition: string;
    snapshotId: string;
    withheld: number;
    final?: boolean;
    standingsFetchedAt?: Date; fixturesFetchedAt?: Date;
    standingsCrests?: Record<number, import("./assetPipeline").AssetReference>;
    competitionAsset?: import("./assetPipeline").AssetReference;
    clubPaths?: Record<number,string>;
};
const object = (v: unknown): Raw => v !== null && typeof v === 'object' && !Array.isArray(v) ? v as Raw : {};
const policyHash = () => competitionHash(SUPER_CUP_2027_DATE_DECISION);
function snapshotHash(s: Omit<RealCompetitionSnapshot, 'id' | 'contentHash'>) { return competitionHash(s); }
function sourceIdentity(row: unknown) { const r = object(row), f = object(r.fixture), l = object(r.league), t = object(r.teams); return [f.id, l.id, l.season, object(t.home).id, object(t.away).id]; }
function metadata(id: number, season: number, value: unknown) { const identity = realCompetitionIdentity(id, season); if (!identity)
    throw Error('REAL_COMPETITION_NOT_REVIEWED'); const rows = clubSourceResponse(value); if (rows.length !== 1)
    throw Error('REAL_COMPETITION_METADATA_INVALID'); const r = object(rows[0]), l = object(r.league), c = object(r.country); if (l.id !== id || l.type !== identity.type || l.name !== identity.name || c.name !== identity.country || !Array.isArray(r.seasons) || !r.seasons.some(s => object(s).year === season))
    throw Error('REAL_COMPETITION_METADATA_INVALID'); return identity; }
export function verifyRealCompetitionSnapshot(snapshot: RealCompetitionSnapshot, club: ClubRealBinding) { const { id, contentHash, ...base } = snapshot; if (snapshot.clubId !== club.id || snapshot.payload.providerTeamId !== club.apiFootballId || snapshotHash(base) !== contentHash || id !== 'crcs-' + contentHash || snapshot.payload.version !== 1 || snapshot.payload.datePolicyHash !== policyHash())
    throw Error('REAL_SNAPSHOT_INTEGRITY_FAILED'); metadata(snapshot.providerLeagueId, snapshot.season, snapshot.payload.metadata); if (!readFixtureSnapshot(snapshot.payload.fixtures, snapshot.providerLeagueId, snapshot.season, club.apiFootballId))
    throw Error('REAL_SNAPSHOT_FIXTURES_INVALID'); if (snapshot.payload.standings !== null && !readStandingsSnapshot(snapshot.payload.standings, snapshot.providerLeagueId, snapshot.season, club.apiFootballId))
    throw Error('REAL_SNAPSHOT_STANDINGS_INVALID'); return snapshot; }
/** Missing/empty observations retain old games. Only an explicit cancelled/status revision changes a match. */
export function prepareClubSeason(input: {
    club: ClubRealBinding;
    season: number;
    primaryPublicationId: string;
    observations: ClubCompetitionObservation[];
    previous?: RealCompetitionSnapshot[];
}) {
    if (!input.club.id || !Number.isSafeInteger(input.club.apiFootballId) || input.club.apiFootballId <= 0 || !/^cp-[a-f0-9]{64}$/.test(input.primaryPublicationId))
        throw Error('REAL_CLUB_BINDING_INVALID');
    const snapshots = new Map<number, RealCompetitionSnapshot>();
    for (const s of input.previous ?? []) {
        verifyRealCompetitionSnapshot(s, input.club);
        if (s.season !== input.season || snapshots.has(s.providerLeagueId))
            throw Error('REAL_PREVIOUS_SCOPE_INVALID');
        snapshots.set(s.providerLeagueId, s);
    }
    const pending: {
        providerLeagueId: number;
        reason: string;
        fixtures: number;
    }[] = [], seen = new Set<number>();
    for (const obs of input.observations) {
        if (seen.has(obs.providerLeagueId) || obs.season !== input.season || !Number.isFinite(Date.parse(obs.fetchedAt)) || !/^\d{4}-.*(?:Z|[+-]\d{2}:\d{2})$/.test(obs.fetchedAt) || !/^[a-f0-9]{64}$/.test(obs.sourceHash))
            throw Error('REAL_OBSERVATION_INVALID');
        seen.add(obs.providerLeagueId);
        if (!realCompetitionIdentity(obs.providerLeagueId, obs.season)) {
            pending.push({ providerLeagueId: obs.providerLeagueId, reason: 'IDENTITY_OR_EDITION_UNREVIEWED', fixtures: obs.fixtures.length });
            continue;
        }
        metadata(obs.providerLeagueId, obs.season, obs.metadata);
        const prior = snapshots.get(obs.providerLeagueId);
        if (obs.standings !== undefined && (!Number.isFinite(Date.parse(obs.standingsFetchedAt ?? obs.fetchedAt)) || (prior?.payload.standingsFetchedAt && Date.parse(obs.standingsFetchedAt ?? obs.fetchedAt) < Date.parse(prior.payload.standingsFetchedAt))))
            throw Error('REAL_OBSERVATION_OLDER_THAN_PUBLISHED');
        const parsed = readFixtureSnapshot(obs.fixtures, obs.providerLeagueId, obs.season, input.club.apiFootballId);
        if (!parsed)
            throw Error('REAL_OBSERVATION_FIXTURES_INVALID');
        if (prior && !obs.fixtures.length && obs.standings === undefined)
            continue;
        const rows = new Map<number, unknown>((prior?.payload.fixtures ?? []).map(r => [object(object(r).fixture).id as number, r])), observations = { ...prior?.payload.observations }, withheld = [...(prior?.payload.withheld ?? [])];
        for (const row of obs.fixtures) {
            const id = object(object(row).fixture).id as number, previous = rows.get(id);
            if (observations[String(id)] && Date.parse(obs.fetchedAt) < Date.parse(observations[String(id)].at))
                throw Error('REAL_OBSERVATION_OLDER_THAN_PUBLISHED');
            if (previous && competitionHash(sourceIdentity(previous)) !== competitionHash(sourceIdentity(row)))
                throw Error('REAL_MATCH_IDENTITY_CHANGED');
            if (id === SUPER_CUP_2027_DATE_DECISION.fixtureId || (obs.providerLeagueId === 556 && obs.season === 2026 && object(object(object(row).teams).home).id === 548 && object(object(object(row).teams).away).id === 541)) {
                try {
                    assertOfficialFixtureDateSource(row, { providerLeagueId: obs.providerLeagueId, season: obs.season });
                    applyOfficialFixtureDate(parsed.find(r => r.id === id)!, { providerLeagueId: obs.providerLeagueId, season: obs.season }, SUPER_CUP_2027_DATE_DECISION);
                }
                catch {
                    rows.delete(id);
                    if (!withheld.some(w => competitionHash(w.fixture) === competitionHash(row)))
                        withheld.push({ fixture: row, reason: 'FIXTURE_DATE_DECISION_NOT_APPLICABLE' });
                    delete observations[String(id)];
                    continue;
                }
            }
            for (let i = withheld.length - 1; i >= 0; i--)
                if (object(object(withheld[i].fixture).fixture).id === id)
                    withheld.splice(i, 1);
            rows.set(id, row);
            observations[String(id)] = { at: obs.fetchedAt, sourceHash: obs.sourceHash };
        }
        const standings = obs.standings ?? prior?.payload.standings ?? null;
        if (standings !== null && !readStandingsSnapshot(standings, obs.providerLeagueId, obs.season, input.club.apiFootballId))
            throw Error('REAL_STANDINGS_IDENTITY_INVALID');
        const payload: Payload = { version: 1, providerTeamId: input.club.apiFootballId, metadata: obs.metadata, fixtures: [...rows].sort(([a], [b]) => a - b).map(([, r]) => r), observations, standings, standingsFetchedAt: obs.standings !== undefined ? (obs.standingsFetchedAt ?? obs.fetchedAt) : prior?.payload.standingsFetchedAt ?? null, withheld, fetchedAt: new Date(Math.max(Date.parse(obs.fetchedAt), Date.parse(prior?.payload.fetchedAt ?? obs.fetchedAt), Date.parse(obs.standings !== undefined ? (obs.standingsFetchedAt ?? obs.fetchedAt) : prior?.payload.standingsFetchedAt ?? obs.fetchedAt))).toISOString(), sourceHash: obs.sourceHash, datePolicyHash: policyHash() };
        const base = { clubId: input.club.id, providerLeagueId: obs.providerLeagueId, season: obs.season, payload }, contentHash = snapshotHash(base);
        snapshots.set(obs.providerLeagueId, { ...base, id: 'crcs-' + contentHash, contentHash });
    }
    const ordered = [...snapshots.values()].sort((a, b) => a.providerLeagueId - b.providerLeagueId), ids = new Set<number>();
    for (const s of ordered) {
        verifyRealCompetitionSnapshot(s, input.club);
        for (const row of s.payload.fixtures) {
            const id = object(object(row).fixture).id as number;
            if (ids.has(id))
                throw Error('REAL_DUPLICATE_MATCH_ACROSS_COMPETITIONS');
            ids.add(id);
        }
    }
    const base = { version: 1 as const, club: input.club, season: input.season, primaryPublicationId: input.primaryPublicationId, snapshots: ordered }, contentHash = competitionHash(base);
    return { plan: { ...base, contentHash }, pending };
}
export function validateClubSeasonPlan(plan: ClubSeasonPlan) { const { contentHash, ...base } = plan; if (plan.version !== 1 || competitionHash(base) !== contentHash)
    throw Error('REAL_SEASON_MANIFEST_INVALID'); const rebuilt = prepareClubSeason({ club: plan.club, season: plan.season, primaryPublicationId: plan.primaryPublicationId, observations: [], previous: plan.snapshots }); if (rebuilt.plan.contentHash !== contentHash)
    throw Error('REAL_SEASON_MANIFEST_INVALID'); }
export function compileRealCompetition(snapshot: RealCompetitionSnapshot, club: ClubRealBinding): VerifiedClubCompetition {
    verifyRealCompetitionSnapshot(snapshot, club);
    const identity = realCompetitionIdentity(snapshot.providerLeagueId, snapshot.season)!, raw = snapshot.payload.fixtures, parsed = readFixtureSnapshot(raw, snapshot.providerLeagueId, snapshot.season, club.apiFootballId)!; const fixtures = parsed.map(row => { if (row.id !== SUPER_CUP_2027_DATE_DECISION.fixtureId)
    return row; assertOfficialFixtureDateSource(raw.find(r => object(object(r).fixture).id === row.id), { providerLeagueId: snapshot.providerLeagueId, season: snapshot.season }); return applyOfficialFixtureDate(row, { providerLeagueId: snapshot.providerLeagueId, season: snapshot.season }, SUPER_CUP_2027_DATE_DECISION); }) as (FixtureRow & {
    sourceDate?: string;
    dateEvidence?: string;
})[]; const observed=Object.values(snapshot.payload.observations).map(r=>Date.parse(r.at)); const fixturesFetchedAt=new Date(observed.length?Math.max(...observed):Date.parse(snapshot.payload.fetchedAt));
    return { providerLeagueId: identity.id, season: identity.season, name: identity.name, type: identity.type, edition: identity.edition, snapshotId: snapshot.id, withheld: snapshot.payload.withheld.length, fixturesFetchedAt, standingsFetchedAt: snapshot.payload.standingsFetchedAt ? new Date(snapshot.payload.standingsFetchedAt) : undefined, fetchedAt: new Date(snapshot.payload.fetchedAt), fixtures, standings: snapshot.payload.standings && snapshot.payload.standingsFetchedAt ? readStandingsSnapshot(snapshot.payload.standings, identity.id, identity.season, club.apiFootballId) ?? undefined : undefined };
}
export function currentRealCompetition(projection: VerifiedClubCompetition, now: Date): VerifiedClubCompetition | null {
    if (!competitionFresh(projection.fetchedAt, now)) return null;
    if (!projection.standingsFetchedAt || competitionFresh(projection.standingsFetchedAt, now)) return projection;
    return { ...projection, standings: undefined };
}
export function projectRealCompetition(snapshot: RealCompetitionSnapshot, club: ClubRealBinding, now = new Date()) {
    return currentRealCompetition(compileRealCompetition(snapshot, club), now);
}
