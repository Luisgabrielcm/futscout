import {readDimayor2026Final,type DimayorEvidence} from './clubDimayorAuthority'
import {realTeamProviderId} from './clubRealTeamIdentity'
import {proveReviewedMultiPhaseFinal} from './clubCompetitionFinalityFormats'
import { proveEliteserien2026Final, proveFinalLeagueTable, proveReviewedRegularSeasonFinal } from "./clubCompetitionFinality"
import { competitionEditionLabel, proveJamshedpurLastFinal } from "./clubHistoricalCompetition"
import { assertLaLiga2026Calendar } from "./clubCompetitionCalendar"
import { approvedCompetitionIdentity, assertCompetitionIdentity, assertCompetitionTeamContexts } from "./clubCompetitionIdentity"
import { competitionHash } from "./clubCompetitionIntegrity"
import { readFixtureSnapshot, readStandingsSnapshot } from "./clubCompetitionSnapshot"
import { prepareClubCompetition, type LocalClub } from "./clubCompetitionImport"

export type CompetitionPlan = {
  version: 1; leagueId: string; leagueCountry: string; providerLeagueId: number; season: number;
  seasonStart: string; seasonEnd: string; fetchedAt: string; sourceHash: string;
  clubs: { id: string; slug: string; apiFootballId: number; standingsId: string; fixturesId: string; fixtureHash: string; catalogLeagueId?: string; eaClubId?: string | null; catalogApiFootballId?: number | null }[];
  standingsId: string; standingsHash: string; contentHash: string;
  identityBinding?: { id: string; hash: string };
  finality?: "VERIFIED_FINAL_V1";
  standingsAuthority?: {kind:string;proofHash:string;captureHash:string};
  editionState?: "SOURCE_CURRENT_AFTER_SCHEDULED_END";
}
export function prepareCompetitionPublication(input: {
  leagueId: string; leagueCountry: string; providerLeagueId: number; season: number; fetchedAt: Date;
  confirmFinal?: boolean; historicalIdentityId?: string; officialStandings?: DimayorEvidence;
  league: unknown; teams: unknown; standings: unknown; fixtures: unknown; clubs: readonly LocalClub[];
}) {
  const prepared = prepareClubCompetition({...input, clubs: input.clubs.map(club => ({...club, apiFootballId: realTeamProviderId(club, input.season)}))})
  const authority=input.officialStandings?readDimayor2026Final({...input,official:input.officialStandings}):null
  if(authority) prepared.standings.payload=authority.payload
  const leagueResponse = (input.league as { response: { country: { name: string; code?: string }; seasons: { year: number; start: string; end: string; current: boolean; coverage: { standings?: boolean } }[] }[] }).response[0]
  const binding = approvedCompetitionIdentity(input.leagueId, input.providerLeagueId, input.season, input.historicalIdentityId)
  if (binding) assertCompetitionTeamContexts(binding, (input.teams as {response:{team:{id:number;national?:boolean;country?:string}}[]}).response)
  const identityBinding = binding ? assertCompetitionIdentity(binding, { localCountry: input.leagueCountry,
    sourceCountry: leagueResponse.country?.name, sourceCountryCode: leagueResponse.country?.code ?? null,
    teamIds: (input.teams as {response:{team:{id:number}}[]}).response.map(row => row.team.id), clubs: input.clubs }) : undefined
  if (!binding && leagueResponse.country?.name !== input.leagueCountry) throw Error("LEAGUE_COUNTRY_UNVERIFIED")
  const season = leagueResponse.seasons.find(row => row.year === input.season)
  const day = input.fetchedAt.toISOString().slice(0, 10)
  const finalEvidence = season && { ...input, seasonEnd: season.end, sourceCurrent: season.current, observedAt: input.fetchedAt }
  const final = input.confirmFinal === true && !!finalEvidence && (
    authority ? input.leagueId==='real-competition-api-football-239-2026-atletico-nacional' && season?.end==='2026-12-16' : binding?.providerLeagueId === 103 && input.season === 2026
      ? proveEliteserien2026Final(finalEvidence)
      : proveJamshedpurLastFinal(finalEvidence) || proveReviewedMultiPhaseFinal(finalEvidence) || proveReviewedRegularSeasonFinal(finalEvidence) || proveFinalLeagueTable({ ...finalEvidence, reviewedDoubleRoundRobin: binding?.id === 'api-football-140-2026-real-v1' || binding?.providerLeagueId === 71 && input.season === 2026 })
  )
  if (input.confirmFinal && !final) throw Error("COMPETITION_FINALITY_UNVERIFIED")
  if (!season || (!final && season.current !== true) || !/^\d{4}-\d{2}-\d{2}$/.test(season.start) || !/^\d{4}-\d{2}-\d{2}$/.test(season.end) ||
      season.start > day || (season.end < day && !final && binding?.allowCurrentAfterSeasonEnd !== true) || season.coverage?.standings !== true) throw Error("CURRENT_SEASON_COVERAGE_UNVERIFIED")
  competitionEditionLabel({...input,seasonStart:season.start,seasonEnd:season.end})
  const standingGroups = (prepared.standings.payload as {league:{standings:{all:{played:number}}[][]}}).league.standings
  const sourceFixtures = (input.fixtures as {response:{teams:{home:{id:number};away:{id:number}};fixture:{status:{short:string}}}[]}).response
  assertLaLiga2026Calendar(binding?.id, {groupSizes:standingGroups.map(group=>group.length),matches:sourceFixtures.map(row=>({homeId:row.teams.home.id,awayId:row.teams.away.id})),standingsPlayed:standingGroups.flat().reduce((sum,row)=>sum+row.all.played,0),completed:sourceFixtures.filter(row=>["FT","AET","PEN"].includes(row.fixture.status.short)).length})
  const standingsHash = competitionHash(prepared.standings.payload)
  const standingsId = `cs-${competitionHash([input.leagueId, input.providerLeagueId, input.season, standingsHash])}`
  const fixtures = prepared.fixtures.map(row => {
    const fixtureHash = competitionHash(row.payload)
    return { ...row, fixtureHash, fixturesId: `cf-${competitionHash([row.clubId, input.providerLeagueId, input.season, row.providerTeamId, fixtureHash])}` }
  })
  const base = { ...(authority?{standingsAuthority:authority.authority}:{}), ...(final ? { finality: "VERIFIED_FINAL_V1" as const } : {}), ...(identityBinding ? { identityBinding } : {}), ...(!final && season.end < day ? {editionState: "SOURCE_CURRENT_AFTER_SCHEDULED_END" as const} : {}), version: 1 as const, leagueId: input.leagueId, leagueCountry: input.leagueCountry,
    providerLeagueId: input.providerLeagueId, season: input.season, seasonStart: season.start, seasonEnd: season.end,
    fetchedAt: input.fetchedAt.toISOString(), sourceHash: competitionHash([input.league, input.teams, input.standings, input.fixtures,...(input.officialStandings?[input.officialStandings]:[])]),
    clubs: fixtures.map(row => ({ id: row.clubId, slug: row.slug, apiFootballId: row.providerTeamId, ...(input.clubs.find(c=>c.id===row.clubId)!.apiFootballId !== row.providerTeamId ? {catalogApiFootballId: input.clubs.find(c=>c.id===row.clubId)!.apiFootballId} : {}), standingsId, fixturesId: row.fixturesId, fixtureHash: row.fixtureHash, ...(binding ? {catalogLeagueId: binding.members.find(member => member.clubId === row.clubId)!.expectedCatalogLeagueId, eaClubId: binding.members.find(member => member.clubId === row.clubId)!.eaClubId} : {}) })).sort((a, b) => a.id.localeCompare(b.id)),
    standingsId, standingsHash }
  return { plan: { ...base, contentHash: competitionHash(base) } satisfies CompetitionPlan, standings: prepared.standings.payload, fixtures, sourceEvidence: { league: input.league, teams: input.teams, standings: input.standings, fixtures: input.fixtures,...(input.officialStandings?{officialStandings:input.officialStandings}:{}) } }
}
export type CompetitionBundle = ReturnType<typeof prepareCompetitionPublication>
export function validateCompetitionBundle(bundle: CompetitionBundle) {
  const { contentHash, ...base } = bundle.plan
  const source = bundle.sourceEvidence
  const rebuilt = prepareCompetitionPublication({ leagueId: bundle.plan.leagueId, leagueCountry: bundle.plan.leagueCountry, providerLeagueId: bundle.plan.providerLeagueId, season: bundle.plan.season, fetchedAt: new Date(bundle.plan.fetchedAt), clubs: bundle.plan.clubs.map(club => ({...club, apiFootballId: Object.hasOwn(club,"catalogApiFootballId") ? club.catalogApiFootballId! : club.apiFootballId, leagueId: club.catalogLeagueId, externalId: club.eaClubId})), ...source, historicalIdentityId: bundle.plan.identityBinding?.id, confirmFinal: bundle.plan.finality === "VERIFIED_FINAL_V1" })
  if (competitionHash(rebuilt.plan) !== competitionHash(bundle.plan)) throw Error("COMPETITION_PLAN_MISMATCH")
  if (competitionHash([source.league, source.teams, source.standings, source.fixtures,...(source.officialStandings?[source.officialStandings]:[])]) !== bundle.plan.sourceHash) throw Error("COMPETITION_SOURCE_DIGEST_MISMATCH")
  if (new Set(bundle.plan.clubs.map(c => c.id)).size !== bundle.plan.clubs.length || new Set(bundle.plan.clubs.map(c => c.apiFootballId)).size !== bundle.plan.clubs.length) throw Error("COMPETITION_DUPLICATE_MEMBER")
  if (competitionHash(base) !== contentHash || competitionHash(bundle.standings) !== bundle.plan.standingsHash || !bundle.plan.clubs.length) throw Error("COMPETITION_DIGEST_MISMATCH")
  for (const club of bundle.plan.clubs) {
    const fixture = bundle.fixtures.find(row => row.clubId === club.id)
    if (!fixture || competitionHash(fixture.payload) !== club.fixtureHash || fixture.fixturesId !== club.fixturesId ||
        !readFixtureSnapshot(fixture.payload, bundle.plan.providerLeagueId, bundle.plan.season, club.apiFootballId) ||
        !readStandingsSnapshot(bundle.standings, bundle.plan.providerLeagueId, bundle.plan.season, club.apiFootballId)) throw Error("COMPETITION_BINDING_MISMATCH")
  }
  if (bundle.fixtures.length !== bundle.plan.clubs.length) throw Error("COMPETITION_EXTRA_FIXTURES")
}
