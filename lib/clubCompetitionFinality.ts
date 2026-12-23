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
/** Reviewed regular seasons whose promotion playoff is a separate competition phase. */
export function proveReviewedRegularSeasonFinal(input: {
  providerLeagueId: number; season: number; seasonEnd: string; sourceCurrent: boolean;
  observedAt: Date; teams: unknown; fixtures: unknown; standings: unknown;
}) {
  const formats: Record<number, { end: string; teams: number; rounds: number; extra: [number, number, number][] }> = {
    113: { end: '2026-12-06', teams: 16, rounds: 30, extra: [[1649505,376,2171],[1649506,2171,376],[1653398,2171,2166],[1653399,2166,2171]] },
    357: { end: '2026-11-07', teams: 10, rounds: 36, extra: [[1648307,3844,3850]] },
  }
  const format = formats[input.providerLeagueId]
  if (!format || input.season !== 2026 || input.seasonEnd !== format.end || input.sourceCurrent !== false ||
      input.observedAt.toISOString().slice(0,10) <= format.end) return false
  const groups = (clubSourceResponse(input.standings)[0] as {league:{standings:Standing[][]}}).league.standings
  const fixtures = clubSourceResponse(input.fixtures) as (Fixture & {fixture:Fixture['fixture'] & {id:number};league:{round:string}})[]
  if (groups.length !== 1 || groups[0].length !== format.teams || new Set(fixtures.map(m=>m.fixture.id)).size !== fixtures.length) return false
  const ids = new Set(groups[0].map(r=>r.team.id))
  if (ids.size !== format.teams) return false
  const sourceIds = new Set((clubSourceResponse(input.teams) as {team:{id:number}}[]).map(r=>r.team.id))
  const expectedSource = new Set([...ids,...format.extra.flatMap(([,h,a])=>[h,a])])
  if (sourceIds.size!==expectedSource.size || [...expectedSource].some(id=>!sourceIds.has(id))) return false
  const regular = fixtures.filter(m=>/^Regular Season - \d+$/.test(m.league.round))
  const extra = fixtures.filter(m=>!regular.includes(m))
  if (regular.length !== format.teams*format.rounds/2 || extra.length !== format.extra.length ||
      extra.some(m=>!format.extra.some(([id,h,a])=>id===m.fixture.id&&h===m.teams.home.id&&a===m.teams.away.id)) ||
      fixtures.some(m=>m.fixture.status.short!=='FT'||!Number.isFinite(Date.parse(m.fixture.date))||Date.parse(m.fixture.date)>=input.observedAt.getTime())) return false
  const pairs = new Map<string,number>(),rounds = new Map<string,number>()
  for (const m of regular) {
    const h=m.teams.home.id,a=m.teams.away.id,n=Number(m.league.round.split(' - ')[1])
    if(!ids.has(h)||!ids.has(a)||h===a||n<1||n>format.rounds)return false
    const pair=h+':'+a;pairs.set(pair,(pairs.get(pair)??0)+1)
    for(const id of [h,a]){const key=n+':'+id;rounds.set(key,(rounds.get(key)??0)+1)}
  }
  if(pairs.size!==format.teams*(format.teams-1)||[...pairs.values()].some(n=>n!==format.rounds/(format.teams-1)/2)||
      rounds.size!==format.teams*format.rounds||[...rounds.values()].some(n=>n!==1))return false
  return groups[0].every(row=>{
    let win=0,draw=0,lose=0,gf=0,ga=0
    for(const m of regular.filter(m=>m.teams.home.id===row.team.id||m.teams.away.id===row.team.id)){
      const home=m.teams.home.id===row.team.id,g=home?m.goals.home:m.goals.away,a=home?m.goals.away:m.goals.home
      if(!Number.isSafeInteger(g)||!Number.isSafeInteger(a)||g<0||a<0)return false
      gf+=g;ga+=a;if(g>a)win++;else if(g<a)lose++;else draw++
    }
    return row.all.played===format.rounds&&row.all.win===win&&row.all.draw===draw&&row.all.lose===lose&&
      row.all.goals.for===gf&&row.all.goals.against===ga&&row.goalsDiff===gf-ga&&row.points===3*win+draw
  })
}
