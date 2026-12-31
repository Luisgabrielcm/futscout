import { clubSchedule, competitionView } from './clubMultiCompetition'
import type { VerifiedClubCompetition } from './clubRealSeason'
import type { TrophyRecord } from './clubTrophies'
import type { PitchPlayer } from './clubPitchLayout'
import {historicalTitleDisplay} from './i18n/clubHistory'

/** Summaries use the same verified snapshots as the full tabs. No inferred results. */
export function clubOverviewMatches(teamId: number | null, competitions: readonly VerifiedClubCompetition[], now: Date) {
  if (!teamId || !Number.isFinite(now.getTime())) return { upcoming: [], results: [] }
  const matches = clubSchedule(teamId, competitions)
  return {
    upcoming: matches.filter(m => !competitions.find(c => c.providerLeagueId === m.competitionId)?.final &&
      ['NS', 'TBD', 'PST'].includes(m.status) && Date.parse(m.date) >= now.getTime()).slice(0, 3),
    results: matches.filter(m => ['FT', 'AET', 'PEN', 'AWD', 'WO'].includes(m.status) &&
      m.homeGoals !== null && m.awayGoals !== null && Date.parse(m.date) <= now.getTime()).reverse().slice(0, 3),
  }
}

export function clubOverviewStandings(teamId: number | null, competitions: readonly VerifiedClubCompetition[]) {
  if (!teamId) return []
  return competitions.flatMap<{competition: VerifiedClubCompetition; group?: string; row: import('./clubCompetitionSnapshot').StandingRow | null; stage: string | null}>(competition => {
    const view = competitionView(competition, clubSchedule(teamId, [competition]))
    if (view.kind === 'STANDINGS') return view.groups.flatMap(group => group.rows.filter(row => row.teamId === teamId)
      .map(row => ({ competition, group: group.label, row, stage: null })))
    return view.kind === 'CUP_STAGE' ? [{ competition, group: undefined, row: null, stage: view.stage.label }] : []
  })
}

export function clubOverviewEconomics(players: readonly PitchPlayer[]) {
  const unique = [...new Map(players.map(player => [player.id, player])).values()]
  const currencies = new Map<string, number>()
  const values = unique.flatMap(player => {
    const value = player.marketValue === null ? null : Number(player.marketValue)
    if (value === null || !Number.isFinite(value) || value < 0) return []
    const currency = player.card?.marketCurrency ?? 'EUR'
    currencies.set(currency, (currencies.get(currency) ?? 0) + value)
    return [value]
  })
  const ages = unique.flatMap(player => typeof player.card?.age === 'number' && Number.isFinite(player.card.age) && player.card.age >= 0 ? [player.card.age] : [])
  return { values: [...currencies].map(([currency, value]) => ({currency, value})),
    valueCoverage: values.length, age: ages.length ? ages.reduce((sum, age) => sum + age, 0) / ages.length : null,
    ageCoverage: ages.length, total: unique.length, estimated: unique.some(p => p.economicMarketValue?.noticeRequired) }
}

export function clubOverviewTitles(records: readonly TrophyRecord[],locale:'pt'|'en'='pt') {
  const groups = new Map<string, { name: string; competitionKey:string; editions: string[] }>()
  const seen = new Set<string>()
  for (const record of records) {
    if (record.result !== 'CHAMPION' || seen.has(record.achievementKey)) continue
    seen.add(record.achievementKey)
    const key = record.competitionKey + ':' + record.phase
    const group = groups.get(key) ?? { name: historicalTitleDisplay(record,locale), competitionKey:record.competitionKey, editions: [] }
    group.editions.push(record.edition); groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => b.editions.length - a.editions.length || a.name.localeCompare(b.name)).slice(0, 3)
}

/** Only reviewed public URLs; internal snapshot locators, hashes and decisions never reach the UI. */
export function clubPublicReferences(records: readonly TrophyRecord[]) {
  return [...new Set(records.flatMap(record => record.evidence.flatMap(evidence => {
    try { const url = new URL(evidence.source); return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash ? [url.href] : [] }
    catch { return [] }
  })))].sort()
}
