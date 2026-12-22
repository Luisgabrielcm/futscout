import { clubSourceResponse } from "./clubCompetitionImport"

type Totals = { played: number; win: number; draw: number; lose: number; goals: { for: number; against: number } }
type Fixture = { fixture: { date: string; status: { short: string } }; teams: { home: { id: number }; away: { id: number } }; goals: { home: number; away: number } }
type Standing = { team: { id: number }; all: Totals; goalsDiff: number; points: number }

export function proveFinalLeagueTable(input: {
  reviewedDoubleRoundRobin: boolean
  seasonEnd: string
  sourceCurrent: boolean
  observedAt: Date
  teams: unknown
  fixtures: unknown
  standings: unknown
}) {
  const day = input.observedAt.toISOString().slice(0, 10)
  if (!input.reviewedDoubleRoundRobin || input.sourceCurrent !== false || day <= input.seasonEnd) return false
  const teams = clubSourceResponse(input.teams) as { team: { id: number } }[]
  const groups = (clubSourceResponse(input.standings)[0] as { league: { standings: Standing[][] } }).league.standings
  const fixtures = clubSourceResponse(input.fixtures) as Fixture[]
  if (teams.length < 2 || groups.length !== 1 || groups[0].length !== teams.length ||
      fixtures.length !== teams.length * (teams.length - 1)) return false
  const totals = new Map<number, Totals>(teams.map(({ team }) => [team.id, { played: 0, win: 0, draw: 0, lose: 0, goals: { for: 0, against: 0 } }]))
  const pairs = new Set<string>()
  for (const match of fixtures) {
    const { home, away } = match.teams
    const pair = home.id + ":" + away.id
    const h = totals.get(home.id), a = totals.get(away.id)
    const hg = match.goals?.home, ag = match.goals?.away
    const date = Date.parse(match.fixture.date)
    if (!h || !a || h === a || pairs.has(pair) || match.fixture.status.short !== "FT" ||
        !Number.isFinite(date) || date >= input.observedAt.getTime() ||
        !Number.isSafeInteger(hg) || !Number.isSafeInteger(ag) || hg < 0 || ag < 0) return false
    pairs.add(pair)
    h.played++; a.played++
    h.goals.for += hg; h.goals.against += ag
    a.goals.for += ag; a.goals.against += hg
    if (hg === ag) { h.draw++; a.draw++ }
    else if (hg > ag) { h.win++; a.lose++ }
    else { a.win++; h.lose++ }
  }
  return new Set(groups[0].map(row => row.team.id)).size === teams.length && groups[0].every(row => {
    const sum = totals.get(row.team.id)
    return sum && sum.played === row.all.played && sum.win === row.all.win && sum.lose === row.all.lose &&
      sum.draw === row.all.draw && sum.goals.for === row.all.goals.for && sum.goals.against === row.all.goals.against &&
      row.goalsDiff === sum.goals.for - sum.goals.against && row.points === sum.win * 3 + sum.draw
  })
}

/** The promotion playoff is part of the provider envelope but not the Eliteserien table. */
export function proveEliteserien2026Final(input: {
  seasonEnd: string
  observedAt: Date
  teams: unknown
  fixtures: unknown
  standings: unknown
}) {
  if (input.seasonEnd !== '2026-12-21') return false
  const fixtures = clubSourceResponse(input.fixtures) as (Fixture & {
    fixture: Fixture['fixture'] & { id: number }
    league: { round: string }
  })[]
  const regular = fixtures.filter(match => /^Regular Season - (?:[1-9]|[12]\d|30)$/.test(match.league.round))
  const playoffs = fixtures.filter(match => match.league.round === 'Final')
  const playoffPairs = new Map([[1657301, '2144:2159'], [1657302, '2159:2144']])
  if (fixtures.length !== 242 || regular.length !== 240 || playoffs.length !== 2 ||
      new Set(fixtures.map(match => match.fixture.id)).size !== 242 ||
      playoffs.some(match => playoffPairs.get(match.fixture.id) !== match.teams.home.id + ':' + match.teams.away.id ||
        match.fixture.status.short !== 'FT' || !Number.isFinite(Date.parse(match.fixture.date)) ||
        Date.parse(match.fixture.date) >= input.observedAt.getTime())) return false

  const teams = (clubSourceResponse(input.teams) as { team: { id: number } }[]).filter(({ team }) => team.id !== 2144)
  if (teams.length !== 16 || clubSourceResponse(input.teams).length !== 17) return false
  return proveFinalLeagueTable({
    ...input,
    reviewedDoubleRoundRobin: true,
    // The exact edition and the completed regular and playoff schedules supersede
    // the provider listing flag, which still advertises this edition as current.
    sourceCurrent: false,
    teams: { ...input.teams as object, results: teams.length, response: teams },
    fixtures: { ...input.fixtures as object, results: regular.length, response: regular },
  })
}
