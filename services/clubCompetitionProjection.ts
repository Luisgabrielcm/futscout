import { clubCompetitionEdition } from "../lib/clubCompetitionEdition"
import { competitionIdentityByRef, sameCompetitionClub } from "../lib/clubCompetitionIdentity"
import type { Prisma } from "../app/generated/prisma/client"
import type { CompetitionPlan } from "../lib/clubCompetitionPublication"
import { competitionFresh, competitionHash } from "../lib/clubCompetitionIntegrity"
import { readFixtureSnapshot, readStandingsSnapshot } from "../lib/clubCompetitionSnapshot"

/** One selected bundle, exact league/team/season; never silently fall back to an older season. */
export async function readPublishedClubCompetition(tx: Prisma.TransactionClient, leagueId: string, clubId: string, providerTeamId: number, now = new Date()) {
  const head = await tx.clubCompetitionCurrent.findUnique({ where: { leagueId } })
  if (!head?.publicationId) return null
  const publication = await tx.clubCompetitionPublication.findUnique({ where: { id: head.publicationId } })
  if (!publication || publication.leagueId !== leagueId) return null
  const plan = publication.manifest as unknown as CompetitionPlan
  if (!plan || plan.version !== 1 || !Array.isArray(plan.clubs)) return null
  const { contentHash, ...base } = plan
  const binding = competitionIdentityByRef(plan.identityBinding)
  const day = now.toISOString().slice(0, 10)
  if (plan.leagueId !== leagueId || publication.id !== `cp-${contentHash}` || competitionHash(base) !== contentHash ||
      !competitionFresh(new Date(plan.fetchedAt), now) || day < plan.seasonStart || (day > plan.seasonEnd && (plan.editionState !== "SOURCE_CURRENT_AFTER_SCHEDULED_END" || binding?.allowCurrentAfterSeasonEnd !== true))) return null
  const identities = await tx.brandAssetIdentity.findMany({ where: { entityType: "LEAGUE", entityId: leagueId, provider: "api-football", status: "VERIFIED" }, select: { providerEntityId: true } })
  const club = await tx.club.findUnique({ where: { id: clubId }, select: { id: true, slug: true, externalId: true, leagueId: true, apiFootballId: true, eaImportVisibility: true } })
  const member = plan.clubs.find(row => row.id === clubId && row.apiFootballId === providerTeamId)
  if (identities.length !== 1 || identities[0].providerEntityId !== String(plan.providerLeagueId) || !member ||
      !club || (binding ? !sameCompetitionClub(binding, club) : club.leagueId !== leagueId) || club.apiFootballId !== providerTeamId || club.slug !== member.slug || club.eaImportVisibility !== "PUBLIC") return null
  const league = await tx.league.findUnique({where:{id:leagueId},select:{id:true,slug:true,name:true,country:true}})
  if (!league || league.country !== plan.leagueCountry) return null
  const [standing, fixture] = await Promise.all([
    tx.leagueStandingsSnapshot.findUnique({ where: { id: plan.standingsId } }),
    tx.clubFixtureSnapshot.findUnique({ where: { id: member.fixturesId } }),
  ])
  if (!standing?.publishedAt || !fixture?.publishedAt || standing.provider !== "API_FOOTBALL" || fixture.provider !== "API_FOOTBALL" ||
      standing.leagueId !== leagueId || fixture.clubId !== clubId || standing.providerLeagueId !== plan.providerLeagueId || fixture.providerLeagueId !== plan.providerLeagueId ||
      standing.season !== plan.season || fixture.season !== plan.season || fixture.providerTeamId !== providerTeamId ||
      standing.contentHash !== plan.standingsHash || fixture.contentHash !== member.fixtureHash ||
      competitionHash(standing.payload) !== plan.standingsHash || competitionHash(fixture.payload) !== member.fixtureHash) return null
  const groups = readStandingsSnapshot(standing.payload, plan.providerLeagueId, plan.season, providerTeamId)
  const fixtures = readFixtureSnapshot(fixture.payload, plan.providerLeagueId, plan.season, providerTeamId)
  if (!groups || !fixtures) return null
  return { league, hasCatalogLeague: !(binding && "newLocalLeague" in binding), edition: clubCompetitionEdition(plan.season, plan.seasonStart, plan.seasonEnd), season: plan.season, providerLeagueId: plan.providerLeagueId, fetchedAt: new Date(plan.fetchedAt), groups, fixtures }
}
