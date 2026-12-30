type RecordValue = Record<string, unknown>
const object = (value: unknown): RecordValue | null => value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null
const id = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0
const count = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0

export type StandingRow = { teamId: number; team: string; rank: number; played: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number; goalDifference: number; points: number; description?: string }
export type StandingGroup = { label?: string; rows: StandingRow[] }
export type FixtureRow = { id: number; date: string; homeId: number; awayId: number; home: string; away: string; homeGoals: number | null; awayGoals: number | null; penaltyHome?: number; penaltyAway?: number; status: string; round: string | null; isHome: boolean; opponent: string }

// Payload is the first response element from API-Football, not an invented table.
export function readStandingsSnapshot(payload: unknown, providerLeagueId: number, season: number, providerTeamId: number): StandingGroup[] | null {
  const league = object(object(payload)?.league)
  if (!league || league.id !== providerLeagueId || league.season !== season || !id(providerTeamId)) return null
  const groups = league.standings
  if (!Array.isArray(groups) || !groups.length) return null
  const seen = new Set<number>()
  const parsed = groups.map(group => {
    const groupSeen = new Set<number>()
    if (!Array.isArray(group) || !group.length) return null
    const rows = group.map((value): StandingRow | null => {
      const row = object(value), team = object(row?.team), all = object(row?.all), goals = object(all?.goals)
      if (!row || !team || !all || !goals || !id(team.id) || typeof team.name !== "string" ||
          !count(row.rank) || row.rank === 0 || !Number.isSafeInteger(row.points) || !Number.isSafeInteger(row.goalsDiff) ||
          !count(all.played) || !count(all.win) || !count(all.draw) || !count(all.lose) ||
          !count(goals.for) || !count(goals.against) || all.played !== all.win + all.draw + all.lose || row.goalsDiff !== goals.for - goals.against || groupSeen.has(team.id)) return null
      seen.add(team.id)
      groupSeen.add(team.id)
      return { teamId: team.id, team: team.name, rank: row.rank, played: all.played,
        wins: all.win, draws: all.draw, losses: all.lose, goalsFor: goals.for, goalsAgainst: goals.against,
        goalDifference: row.goalsDiff as number, points: row.points as number,
        ...(typeof row.description === "string" && row.description.trim().length <= 160 ? { description: row.description.trim() } : {}) }
    })
    return rows.every((row): row is StandingRow => row !== null) ? { rows, label: typeof object(group[0])?.group === "string" ? String(object(group[0])?.group) : undefined } : null
  })
  if (parsed.some(group => group === null) || !seen.has(providerTeamId)) return null
  return parsed as StandingGroup[]
}

// Exact league/season/team checks prevent showing another club's schedule.
export function readFixtureSnapshot(payload: unknown, providerLeagueId: number, season: number, providerTeamId: number): FixtureRow[] | null {
  if (!Array.isArray(payload) || !id(providerTeamId)) return null
  const seen = new Set<number>()
  const rows = payload.map((value): FixtureRow | null => {
    const entry = object(value), league = object(entry?.league), fixture = object(entry?.fixture),
      teams = object(entry?.teams), home = object(teams?.home), away = object(teams?.away),
      goals = object(entry?.goals), status = object(fixture?.status)
    const date = fixture?.date
    if (!entry || !league || league.id !== providerLeagueId || league.season !== season ||
        !fixture || !id(fixture.id) || seen.has(fixture.id) || typeof date !== "string" || !Number.isFinite(Date.parse(date)) || !/(?:Z|[+-]\d{2}:\d{2})$/.test(date) ||
        !home || !away || !id(home.id) || !id(away.id) || home.id === away.id || (home.id !== providerTeamId && away.id !== providerTeamId) ||
        typeof home.name !== "string" || typeof away.name !== "string" || !status || typeof status.short !== "string" || !["TBD","NS","1H","HT","2H","ET","BT","P","SUSP","INT","FT","AET","PEN","PST","CANC","ABD","AWD","WO","LIVE"].includes(status.short) ||
        !goals || (goals.home !== null && !count(goals.home)) || (goals.away !== null && !count(goals.away))) return null
    seen.add(fixture.id)
    const penalty = object(object(entry.score)?.penalty)
    return { id: fixture.id, date, homeId: home.id, awayId: away.id, home: home.name, away: away.name,
      ...(status.short === 'PEN' && count(penalty?.home) && count(penalty?.away) ? { penaltyHome: penalty.home, penaltyAway: penalty.away } : {}),
      homeGoals: goals.home as number | null, awayGoals: goals.away as number | null, status: status.short, round: typeof league.round === "string" && league.round.trim() ? league.round : null, isHome: home.id === providerTeamId, opponent: home.id === providerTeamId ? away.name : home.name }
  })
  return rows.every((row): row is FixtureRow => row !== null) ? rows.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id) : null
}
