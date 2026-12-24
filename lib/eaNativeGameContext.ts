import type { NativeInput, NativeRow } from './eaWeeklyCatalog'
import { nativeTable } from './eaWeeklyCatalog'
import labels from './fc27NationalityLabels.json'

type Club = { eaTeamId: string; name: string }
export type NativeNationalTeam = Club & { shirt: number | null }
export type NativeGameLoan = { parent: Club; until: string; purchaseFlag: boolean; futureOptionRaw: number }

// EA team 111596 is a representative selection listed among clubs in league 76.
export const isNativeRepresentativeTeam = (teamId: string | number | null) => Number(teamId) === 111596

const nationalityLabels: Record<string, string> = labels
const validLabel = (value: unknown) => typeof value === 'string' && value.trim() && value.length <= 120 ? value : undefined
const shirtNumber = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 99 ? value : null

export function projectNativeGameContext(input: NativeInput) {
  const names = new Map([...(input.tables.find(table => table.name === 'playernames')?.records ?? []),
    ...nativeTable(input, 'dcplayernames')].map(row => [row.nameid, row.name]))
  const teams = new Map(nativeTable(input, 'teams').flatMap(row => {
    const name = validLabel(row.teamname)
    return name ? [[String(row.teamid), { eaTeamId: String(row.teamid), name }] as const] : []
  }))
  const internationalLeagues = new Set(nativeTable(input, 'leagues').filter(row =>
    row.isinternationalleague === 1 && row.iswomencompetition === 0).map(row => row.leagueid))
  const internationalTeams = new Set(nativeTable(input, 'leagueteamlinks').filter(row =>
    internationalLeagues.has(row.leagueid)).map(row => String(row.teamid)))
  const freeAgentTeam = '111592'
  const freeAgentLeague = 382
  const freeAgentScope = teams.has(freeAgentTeam) && nativeTable(input, 'leagueteamlinks').some(row =>
    String(row.teamid) === freeAgentTeam && row.leagueid === freeAgentLeague)
  const freeAgentLinks = new Map<string, number>()
  const conflictingMembership = new Set<string>()
  const national = new Map<string, Map<string, NativeNationalTeam>>()
  const ambiguousNational = new Set<string>()
  for (const row of nativeTable(input, 'teamplayerlinks')) {
    const id = String(row.playerid), teamId = String(row.teamid)
    if (teamId === freeAgentTeam) freeAgentLinks.set(id, (freeAgentLinks.get(id) ?? 0) + 1)
    else if (!internationalTeams.has(teamId)) conflictingMembership.add(id)
    if (!internationalTeams.has(teamId)) continue
    const team = teams.get(teamId)
    const memberships = national.get(id) ?? new Map<string, NativeNationalTeam>()
    if (!team || memberships.has(teamId)) {
      ambiguousNational.add(id)
      continue
    }
    memberships.set(teamId, { ...team, shirt: shirtNumber(row.jerseynumber) })
    national.set(id, memberships)
  }
  const loans = new Map<string, NativeGameLoan | undefined>()
  for (const row of nativeTable(input, 'playerloans')) {
    const id = String(row.playerid)
    const parent = teams.get(String(row.teamidloanedfrom))
    const days = row.loandateend
    const option = row.futureoptiontobuy
    if (loans.has(id) || !parent || typeof days !== 'number' || !Number.isSafeInteger(days) || days < 150000 || days > 230000
      || row.isloantobuy !== 0 && row.isloantobuy !== 1 || typeof option !== 'number' || !Number.isSafeInteger(option) || option < 0) {
      loans.set(id, undefined)
      continue
    }
    loans.set(id, { parent, until: new Date(Date.UTC(1582, 9, 14) + days * 86400000).toISOString().slice(0, 10),
      purchaseFlag: row.isloantobuy === 1, futureOptionRaw: option })
  }
  return (eaId: string, row: NativeRow) => {
    const id = row.nationality
    return {
      gameNationalityEaId: typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : undefined,
      gameNationality: nationalityLabels[String(id)],
      gameShirtName: validLabel(names.get(row.playerjerseynameid)),
      gameNationalTeams: ambiguousNational.has(eaId) ? undefined : [...(national.get(eaId)?.values() ?? [])],
      gameLoan: loans.has(eaId) ? loans.get(eaId) : null,
      gameFreeAgent: freeAgentScope && freeAgentLinks.get(eaId) === 1 &&
        !conflictingMembership.has(eaId) && !loans.has(eaId) ? true as const : undefined,
    }
  }
}
