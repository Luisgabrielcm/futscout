import {realTeamProviderId} from '../lib/clubRealTeamIdentity'
import assert from 'node:assert/strict'
import type { PoolClient } from 'pg'
import { competitionHash } from '../lib/clubCompetitionIntegrity'
import { clubSourceResponse } from '../lib/clubCompetitionImport'
import type { CompetitionPlan } from '../lib/clubCompetitionPublication'
import { validateClubSeasonPlan, type ClubSeasonPlan } from '../lib/clubRealSeason'
import { competitionIdentityByRef, sameCompetitionClub } from '../lib/clubCompetitionIdentity'
import type {prepareCompetitionPublication} from '../lib/clubCompetitionPublication'
import type {DependentRefresh} from './clubCompetitionAtomicRefresh'

type Primary = Parameters<typeof prepareCompetitionPublication>[0]
type Inputs = {deployment:string;scope:{clubIds:string[];groupIds:string[]};previousPublication:string;previousRevision:number;previousFetchedAt:string;observedFixtures:{date:string;status:string}[];seasonEnd:string;league:Pick<Primary,'leagueId'|'leagueCountry'|'providerLeagueId'|'season'|'clubs'|'confirmFinal'>;dependents:Pick<DependentRefresh,'previous'|'revision'>[]}
type Active = { deployment: string; selection: string }
type Fixture = { fixture: { date: string; status: { short: string } } }
type Manifest = Omit<ClubSeasonPlan, 'snapshots'> & {
  snapshots: Omit<ClubSeasonPlan['snapshots'][number], 'payload'>[]
}

export async function readClubRenewalPreflight(db: PoolClient, input: {
  leagueId: string
  scope: Inputs['scope']
  expectedSelection: string
  observeActive: () => Promise<Active>
}): Promise<Inputs> {
  const before = await input.observeActive()
  assert.match(before.deployment, /^dpl_[A-Za-z0-9]+$/)
  assert.match(before.selection, /^[a-f0-9]{64}$/)
  assert.equal(before.selection, input.expectedSelection, 'CLUB_SCOPE_SELECTION_CHANGED')
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
  try {
    const { rows: [head] } = await db.query<{
      publicationId: string; revision: number; manifest: CompetitionPlan
      sourceEvidence: { league: unknown; teams: unknown; standings: unknown; fixtures: unknown }
    }>(`SELECT c."publicationId", c.revision, p.manifest, p."sourceEvidence"
        FROM "ClubCompetitionCurrent" c JOIN "ClubCompetitionPublication" p
        ON p.id=c."publicationId" AND p."leagueId"=c."leagueId"
        WHERE c."leagueId"=$1`, [input.leagueId])
    assert(head && Number.isSafeInteger(head.revision) && head.revision > 0, 'CLUB_PRIMARY_BASELINE_MISSING')
    const { contentHash, ...plan } = head.manifest
    assert.equal(plan.version, 1)
    assert.equal(plan.leagueId, input.leagueId)
    assert.equal(competitionHash(plan), contentHash, 'CLUB_PRIMARY_HASH_CHANGED')
    assert.equal(head.publicationId, 'cp-' + contentHash)
    const evidence = head.sourceEvidence
    assert(evidence, 'CLUB_PRIMARY_EVIDENCE_MISSING')
    assert.equal(competitionHash([evidence.league, evidence.teams, evidence.standings, evidence.fixtures]),
      plan.sourceHash, 'CLUB_PRIMARY_SOURCE_CHANGED')
    const observedFixtures = (clubSourceResponse(evidence.fixtures) as Fixture[]).map(({ fixture }) => {
      assert(Number.isFinite(Date.parse(fixture.date)) && typeof fixture.status.short === 'string')
      return { date: fixture.date, status: fixture.status.short }
    })

    const identity = await db.query(`SELECT l.country, i."providerEntityId" FROM "League" l
      JOIN "BrandAssetIdentity" i ON i."entityId"=l.id AND i."entityType"='LEAGUE'
      WHERE l.id=$1 AND i.provider='api-football' AND i.status='VERIFIED'`, [plan.leagueId])
    assert.equal(identity.rows.length, 1, 'CLUB_LEAGUE_IDENTITY_CHANGED')
    assert.equal(identity.rows[0].country, plan.leagueCountry)
    assert.equal(identity.rows[0].providerEntityId, String(plan.providerLeagueId))

    const { rows: clubs } = await db.query<Inputs['league']['clubs'][number] & { eaImportVisibility: string }>(
      `SELECT id, slug, "apiFootballId", "leagueId", "externalId", "eaImportVisibility"
       FROM "Club" WHERE id=ANY($1::text[]) ORDER BY id`, [plan.clubs.map(club => club.id)])
    const binding = competitionIdentityByRef(plan.identityBinding)
    const publicIds = new Set(input.scope.clubIds)
    assert.equal(clubs.length, plan.clubs.length)
    assert(clubs.every(club => publicIds.has(club.id) && club.eaImportVisibility === 'PUBLIC' &&
      (binding ? sameCompetitionClub(binding, club) : club.leagueId === plan.leagueId) &&
      plan.clubs.some(prior => prior.id === club.id && prior.slug === club.slug &&
        prior.apiFootballId === realTeamProviderId(club, plan.season))), 'CLUB_PREFLIGHT_IDENTITY_CHANGED')

    const { rows: dependents } = await db.query<{
      clubId: string; season: number; publicationId: string; revision: number; manifest: Manifest
    }>(`SELECT c."clubId", c.season, c."publicationId", c.revision, p.manifest
        FROM "ClubRealSeasonCurrent" c JOIN "ClubRealSeasonPublication" p ON p.id=c."publicationId"
        WHERE p.manifest->>'primaryPublicationId'=$1 ORDER BY c."clubId", c.season`, [head.publicationId])
    const frozen: Inputs['dependents'] = []
    for (const row of dependents) {
      assert(Number.isSafeInteger(row.revision) && row.revision > 0)
      assert.equal(row.manifest.club.id, row.clubId)
      assert.equal(row.season, plan.season)
      assert.equal(row.manifest.season, row.season)
      assert.equal(row.publicationId, 'crsp-' + row.manifest.contentHash)
      assert(clubs.some(club => club.id === row.clubId && realTeamProviderId(club, plan.season) === row.manifest.club.apiFootballId))
      const references = row.manifest.snapshots
      const stored = await db.query<ClubSeasonPlan['snapshots'][number] & { fetchedAt: Date }>(
        `SELECT id, "clubId", "providerLeagueId", season, "contentHash", payload, "fetchedAt"
         FROM "ClubRealCompetitionSnapshot" WHERE id=ANY($1::text[])`, [references.map(s => s.id)])
      assert.equal(stored.rows.length, references.length)
      const snapshots = references.map(ref => {
        const snapshot = stored.rows.find(s => s.id === ref.id)
        assert(snapshot, 'CLUB_DEPENDENT_SNAPSHOT_MISSING')
        const { payload, fetchedAt, ...metadata } = snapshot
        assert.equal(competitionHash(metadata), competitionHash(ref), 'CLUB_DEPENDENT_REFERENCE_CHANGED')
        assert.equal(fetchedAt.toISOString(), new Date(payload.fetchedAt).toISOString())
        return { ...ref, payload }
      })
      const previous = { ...row.manifest, snapshots }
      validateClubSeasonPlan(previous)
      frozen.push({ previous, revision: row.revision })
    }
    for (const dependent of frozen) for (const snapshot of dependent.previous.snapshots) {
      for (const match of snapshot.payload.fixtures as Fixture[]) observedFixtures.push({date:match.fixture.date,status:match.fixture.status.short})
    }
    const after = await input.observeActive()
    assert(before.deployment === after.deployment && before.selection === after.selection, 'CLUB_ACTIVE_DEPLOYMENT_CHANGED')
    await db.query('COMMIT')
    return {
      deployment: before.deployment, scope: input.scope,
      previousPublication: head.publicationId, previousRevision: head.revision,
      previousFetchedAt: plan.fetchedAt, observedFixtures, seasonEnd: plan.seasonEnd,
      league: {
        leagueId: plan.leagueId, leagueCountry: plan.leagueCountry,
        providerLeagueId: plan.providerLeagueId, season: plan.season, confirmFinal: plan.finality === 'VERIFIED_FINAL_V1',
        clubs: clubs.map(({ id, slug, apiFootballId, leagueId, externalId }) => ({ id, slug, apiFootballId, leagueId, externalId })),
      },
      dependents: frozen,
    }
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined)
    throw error
  }
}
