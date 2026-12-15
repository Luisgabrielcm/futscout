import type { FixtureRow } from "./clubCompetitionSnapshot"

export type OfficialFixtureDateDecision = {
  fixtureId: number
  providerLeagueId: number
  season: number
  homeId: number
  awayId: number
  expectedApiTimestamp: number
  expectedApiDate: string
  officialDate: string
  officialSourceUrl: string
}

/** Keep the provider payload intact; apply a reviewed presentation date only to its exact source row. */
export function applyOfficialFixtureDate(
  fixture: FixtureRow,
  context: { providerLeagueId: number; season: number },
  decision: OfficialFixtureDateDecision,
) {
  if (fixture.id !== decision.fixtureId || context.providerLeagueId !== decision.providerLeagueId ||
      context.season !== decision.season || fixture.homeId !== decision.homeId || fixture.awayId !== decision.awayId ||
      fixture.date !== decision.expectedApiDate || Date.parse(fixture.date) / 1000 !== decision.expectedApiTimestamp ||
      !Number.isFinite(Date.parse(decision.officialDate)) ||
      !/(?:Z|[+-]\d{2}:\d{2})$/.test(decision.officialDate) ||
      !decision.officialSourceUrl.startsWith("https://rfef.es/") ||
      !["NS", "TBD", "PST"].includes(fixture.status)) throw Error("FIXTURE_DATE_DECISION_NOT_APPLICABLE")
  return { ...fixture, date: decision.officialDate, dateEvidence: decision.officialSourceUrl,
    sourceDate: fixture.date }
}


export const SUPER_CUP_2027_DATE_DECISION: OfficialFixtureDateDecision = {
  fixtureId: 1598253, providerLeagueId: 556, season: 2026, homeId: 548, awayId: 541,
  expectedApiDate: "2027-02-02T19:00:00+00:00", expectedApiTimestamp: 1801594800,
  officialDate: "2027-02-03T20:00:00+01:00",
  officialSourceUrl: "https://rfef.es/es/noticias/la-rfef-presenta-en-estambul-la-supercopa-de-espana-2027",
}

/** Admission checks the original Unix timestamp as well as every identity, before parsing/presentation. */
export function assertOfficialFixtureDateSource(raw: unknown, context: {providerLeagueId: number; season: number}, decision = SUPER_CUP_2027_DATE_DECISION) {
  const row = raw as {fixture?:{id?:number;date?:string;timestamp?:number};league?:{id?:number;season?:number};teams?:{home?:{id?:number};away?:{id?:number}}} | null
  if (row?.fixture?.id !== decision.fixtureId || row.fixture.date !== decision.expectedApiDate || row.fixture.timestamp !== decision.expectedApiTimestamp ||
      row.league?.id !== decision.providerLeagueId || row.league.season !== decision.season || context.providerLeagueId !== decision.providerLeagueId || context.season !== decision.season ||
      row.teams?.home?.id !== decision.homeId || row.teams.away?.id !== decision.awayId) throw Error("FIXTURE_DATE_DECISION_NOT_APPLICABLE")
}
