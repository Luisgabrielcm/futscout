import type { FixtureRow } from "./clubCompetitionSnapshot"

export type OfficialFixtureDateDecision = {
  fixtureId: number
  providerLeagueId: number
  season: number
  homeId: number
  awayId: number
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
      fixture.date !== decision.expectedApiDate ||
      !Number.isFinite(Date.parse(decision.officialDate)) ||
      !/(?:Z|[+-]\d{2}:\d{2})$/.test(decision.officialDate) ||
      !decision.officialSourceUrl.startsWith("https://rfef.es/") ||
      !["NS", "TBD", "PST"].includes(fixture.status)) throw Error("FIXTURE_DATE_DECISION_NOT_APPLICABLE")
  return { ...fixture, date: decision.officialDate, dateEvidence: decision.officialSourceUrl,
    sourceDate: fixture.date }
}
