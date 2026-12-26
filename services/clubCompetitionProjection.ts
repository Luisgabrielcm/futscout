import { competitionSourceIdentityEntity, competitionEditionLabel } from "../lib/clubHistoricalCompetition"
import { competitionIdentityByRef, sameCompetitionClub } from "../lib/clubCompetitionIdentity"
import type { Prisma } from "../app/generated/prisma/client"
import type { CompetitionPlan } from "../lib/clubCompetitionPublication"
import { competitionFresh, competitionHash } from "../lib/clubCompetitionIntegrity"
import { readFixtureSnapshot, readStandingsSnapshot } from "../lib/clubCompetitionSnapshot"
import { immutableReadCache } from "../lib/immutableReadCache"
import type { ClubRealBinding } from "../lib/clubRealSeason"
import { readIndexedClubProjection } from './indexedClubProjection'

type Projection = {
  plan: CompetitionPlan
  groups: NonNullable<ReturnType<typeof readStandingsSnapshot>>
  fixtures: NonNullable<ReturnType<typeof readFixtureSnapshot>>
}
const readProjection = immutableReadCache<Projection>(256)
const readStandingSource = immutableReadCache<Projection["groups"]>(64)

/** Older immutable projections predate description. Read it from the same
 * authenticated snapshot, never from rank or a different publication. */
async function projectedStandings(tx: Prisma.TransactionClient, projection: Projection) {
  const { plan } = projection
  const groups = await readStandingSource(JSON.stringify([plan.standingsId, plan.standingsHash]), async () => {
    const standing = await tx.leagueStandingsSnapshot.findUnique({ where: { id: plan.standingsId } })
    if (!standing?.publishedAt || standing.leagueId !== plan.leagueId || standing.season !== plan.season ||
        standing.providerLeagueId !== plan.providerLeagueId || standing.contentHash !== plan.standingsHash ||
        standing.provider !== (plan.standingsAuthority?.kind === 'DIMAYOR_239_2026_FINAL_V1' ? 'DIMAYOR' : 'API_FOOTBALL') ||
        competitionHash(standing.payload) !== plan.standingsHash) throw Error('CLUB_STANDINGS_SOURCE_CHANGED')
    const parsed = readStandingsSnapshot(standing.payload, plan.providerLeagueId, plan.season, plan.clubs[0].apiFootballId)
    if (!parsed) throw Error('CLUB_STANDINGS_SOURCE_INVALID')
    return parsed
  })
  if (!groups) throw Error('CLUB_STANDINGS_SOURCE_INVALID')
  const withoutDescriptions = (value: Projection["groups"]) => value.map(group => ({ ...group,
    rows: group.rows.map(row => { const fields = { ...row }; delete fields.description; return fields }) }))
  if (competitionHash(withoutDescriptions(groups)) !== competitionHash(withoutDescriptions(projection.groups)))
    throw Error('CLUB_STANDINGS_PROJECTION_CHANGED')
  return groups
}
type Head = {
  publicationId: string
  revision: number
  club: ClubRealBinding & { eaImportVisibility: string }
  league: { id: string; slug: string; name: string; country: string }
  identities: string[]
}

export function missingClubCompetitionTable(error: unknown) {
  const failure = error as { code?: string; meta?: { code?: string; message?: string; driverAdapterError?: {
    cause?: { originalCode?: string; originalMessage?: string }
  } } } | null
  if (failure?.code === "P2021") return true
  const cause = failure?.meta?.driverAdapterError?.cause
  return failure?.code === "P2010" &&
    (cause?.originalCode ?? failure.meta?.code) === "42P01" &&
    Boolean((cause?.originalMessage ?? failure.meta?.message)?.includes('"ClubCompetitionCurrent"'))
}

/** One selected bundle, exact league/team/season; never silently fall back to an older season. */
export async function readPublishedClubCompetition(tx: Prisma.TransactionClient, leagueId: string, clubId: string, providerTeamId: number, now = new Date()) {
  const [head] = await tx.$queryRaw<Head[]>`
    SELECT h."publicationId", h.revision, json_build_object('id',c.id,'slug',c.slug,
      'externalId',c."externalId",'leagueId',c."leagueId",'apiFootballId',c."apiFootballId",
      'eaImportVisibility',c."eaImportVisibility") AS club,
      json_build_object('id',l.id,'slug',l.slug,'name',l.name,'country',l.country) AS league,
      ARRAY(SELECT i."providerEntityId" FROM "BrandAssetIdentity" i WHERE i."entityType"='LEAGUE'
        AND i."entityId"=${competitionSourceIdentityEntity(leagueId)} AND i.provider='api-football' AND i.status='VERIFIED' LIMIT 2) AS identities
    FROM "ClubCompetitionCurrent" h
    JOIN "League" l ON l.id=h."leagueId"
    JOIN "Club" c ON c.id=${clubId}
    WHERE h."leagueId"=${leagueId} AND h."publicationId" IS NOT NULL
      AND c."eaImportVisibility"='PUBLIC'`
  if (!head || head.identities.length !== 1) return null
  const { club, league, publicationId } = head
  const key = JSON.stringify([publicationId, head.revision, leagueId, clubId, providerTeamId])
  const projection = await readProjection(key, () => loadProjection(tx, publicationId, leagueId, clubId, providerTeamId))
  if (!projection) return null
  const { plan, groups, fixtures } = projection
  const binding = competitionIdentityByRef(plan.identityBinding)
  const day = now.toISOString().slice(0, 10)
  const fetchedAt = new Date(plan.fetchedAt)
  const final = plan.finality === "VERIFIED_FINAL_V1"
  const validObservation = final
    ? day > plan.seasonEnd && Number.isFinite(fetchedAt.getTime()) && fetchedAt <= now
    : competitionFresh(fetchedAt, now) && day >= plan.seasonStart &&
      (day <= plan.seasonEnd || (plan.editionState === "SOURCE_CURRENT_AFTER_SCHEDULED_END" && binding?.allowCurrentAfterSeasonEnd === true))
  const member = plan.clubs.find(row => row.id === clubId && row.apiFootballId === providerTeamId)
  if (!member || head.identities[0] !== String(plan.providerLeagueId) ||
      (binding ? !sameCompetitionClub(binding, club) : club.leagueId !== leagueId || club.apiFootballId !== providerTeamId) ||
      club.slug !== member.slug || league.country !== plan.leagueCountry ||
      !validObservation) return null
  const clubBinding = { id: club.id, slug: club.slug, externalId: club.externalId, apiFootballId: providerTeamId, leagueId: club.leagueId }
  return { publicationId, clubBinding, league, final, providerTeamId, hasCatalogLeague: !(binding && "newLocalLeague" in binding),
    members: plan.clubs.map(member => ({ clubId: member.id, teamId: member.apiFootballId })),
    edition: competitionEditionLabel(plan), season: plan.season,
    providerLeagueId: plan.providerLeagueId, fetchedAt, groups, fixtures }
}

async function loadProjection(tx: Prisma.TransactionClient, publicationId: string, leagueId: string, clubId: string, providerTeamId: number): Promise<Projection | null> {
  const projected = await readIndexedClubProjection<Projection>(tx, 'competition-v1', publicationId, clubId)
  if (projected) {
    const { contentHash, ...base } = projected.plan
    if (publicationId !== `cp-${contentHash}` || projected.plan.leagueId !== leagueId ||
        competitionHash(base) !== contentHash || !projected.plan.clubs.some(row => row.id === clubId && row.apiFootballId === providerTeamId))
      throw Error('CLUB_PROJECTION_BINDING_CHANGED')
    return { ...projected, groups: await projectedStandings(tx, projected) }
  }
  const publication = await tx.clubCompetitionPublication.findUnique({ where: { id: publicationId }, select: { id: true, leagueId: true, manifest: true } })
  if (!publication || publication.leagueId !== leagueId) return null
  const plan = publication.manifest as unknown as CompetitionPlan
  if (!plan || plan.version !== 1 || !Array.isArray(plan.clubs)) return null
  const { contentHash, ...base } = plan
  if (plan.leagueId !== leagueId || publication.id !== `cp-${contentHash}` || competitionHash(base) !== contentHash) return null
  const member = plan.clubs.find(row => row.id === clubId && row.apiFootballId === providerTeamId)
  if (!member) return null
  const [standing, fixture] = await Promise.all([
    tx.leagueStandingsSnapshot.findUnique({ where: { id: plan.standingsId } }),
    tx.clubFixtureSnapshot.findUnique({ where: { id: member.fixturesId } }),
  ])
  if (!standing?.publishedAt || !fixture?.publishedAt || standing.provider !== (plan.standingsAuthority?.kind==='DIMAYOR_239_2026_FINAL_V1'?'DIMAYOR':'API_FOOTBALL') || fixture.provider !== "API_FOOTBALL" ||
      standing.leagueId !== leagueId || fixture.clubId !== clubId || standing.providerLeagueId !== plan.providerLeagueId || fixture.providerLeagueId !== plan.providerLeagueId ||
      standing.season !== plan.season || fixture.season !== plan.season || fixture.providerTeamId !== providerTeamId ||
      standing.contentHash !== plan.standingsHash || fixture.contentHash !== member.fixtureHash ||
      competitionHash(standing.payload) !== plan.standingsHash || competitionHash(fixture.payload) !== member.fixtureHash) return null
  const groups = readStandingsSnapshot(standing.payload, plan.providerLeagueId, plan.season, providerTeamId)
  const fixtures = readFixtureSnapshot(fixture.payload, plan.providerLeagueId, plan.season, providerTeamId)
  if (!groups || !fixtures) return null
  return { plan, groups, fixtures }
}
