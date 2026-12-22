import { Prisma } from '../app/generated/prisma/client'
import type { PoolClient } from 'pg'
import { catalogueDigest, indexedCatalogueReadsEnabled } from '../lib/indexedCatalogueRead'
import type { CompetitionBundle } from '../lib/clubCompetitionPublication'
import { readFixtureSnapshot, readStandingsSnapshot } from '../lib/clubCompetitionSnapshot'
import { compileRealCompetition, type ClubSeasonPlan, type VerifiedClubCompetition } from '../lib/clubRealSeason'
import { competitionHash } from '../lib/clubCompetitionIntegrity'
import { SUPER_CUP_2027_DATE_DECISION } from '../lib/clubFixtureDateDecision'

type Kind = 'competition-v1' | 'real-season-v1'
export const indexedRealSeasonPolicy = competitionHash(SUPER_CUP_2027_DATE_DECISION)

async function store(db: Pick<PoolClient, 'query'>, kind: Kind, id: string, clubId: string, projection: unknown) {
  const payload = JSON.stringify(projection)
  const digest = catalogueDigest(payload)
  const { rowCount } = await db.query(`INSERT INTO futscout_read.club_projection (kind,publication_id,club_id,payload,payload_digest)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`, [kind, id, clubId, payload, digest])
  if (rowCount === 1) return
  const { rows: [existing] } = await db.query(`SELECT payload_digest FROM futscout_read.club_projection
    WHERE kind=$1 AND publication_id=$2 AND club_id=$3`, [kind, id, clubId])
  if (existing?.payload_digest !== digest) throw Error('CLUB_PROJECTION_REBIND_DENIED')
}

export async function storeIndexedCompetition(db: Pick<PoolClient, 'query'>, bundle: CompetitionBundle) {
  if (!indexedCatalogueReadsEnabled()) return
  const { plan } = bundle
  const fixtures = new Map(bundle.fixtures.map(row => [row.clubId, row.payload]))
  for (const { id, apiFootballId } of plan.clubs) {
    const groups = readStandingsSnapshot(bundle.standings, plan.providerLeagueId, plan.season, apiFootballId)
    const games = readFixtureSnapshot(fixtures.get(id), plan.providerLeagueId, plan.season, apiFootballId)
    if (!groups || !games) throw Error('CLUB_PROJECTION_SOURCE_INVALID')
    await store(db, 'competition-v1', `cp-${plan.contentHash}`, id, { plan, groups, fixtures: games })
  }
}

export async function storeIndexedRealSeason(db: Pick<PoolClient, 'query'>, plan: ClubSeasonPlan) {
  if (!indexedCatalogueReadsEnabled()) return
  await store(db, 'real-season-v1', `crsp-${plan.contentHash}`, plan.club.id, {
    primaryPublicationId: plan.primaryPublicationId, club: plan.club, season: plan.season, policy: indexedRealSeasonPolicy,
    competitions: plan.snapshots.map(snapshot => compileRealCompetition(snapshot, plan.club)),
  })
}

export async function readIndexedClubProjection<T>(tx: Pick<Prisma.TransactionClient, '$queryRaw'>, kind: Kind, id: string, clubId: string) {
  if (!indexedCatalogueReadsEnabled()) return null
  const [row] = await tx.$queryRaw<{ payload: string; payload_digest: string }[]>`
    SELECT payload,payload_digest FROM futscout_read.club_projection
    WHERE kind=${kind} AND publication_id=${id} AND club_id=${clubId}`
  if (!row) return null
  if (catalogueDigest(row.payload) !== row.payload_digest) throw Error('CLUB_PROJECTION_INTEGRITY_FAILED')
  return JSON.parse(row.payload) as T
}

export type StoredRealSeasonCompetition = Omit<VerifiedClubCompetition, 'fetchedAt' | 'standingsFetchedAt' | 'fixturesFetchedAt'> & {
  fetchedAt: string; standingsFetchedAt?: string; fixturesFetchedAt?: string
}
