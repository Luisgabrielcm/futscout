import { compareRosterSnapshots, makeRosterSnapshot, type RosterSnapshot } from './eaRosterTracking'
import { compareNativeTables } from './eaNativeStructuralDiff.mjs'
import { trackCareerReaderPlayers } from '../services/eaRosterTrackingAdapters'

export const EA_CHECK_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000
export type NativeRow = Record<string, string | number | null>
export type NativeTable = { name: string; records: NativeRow[] }
export type CatalogueIdentity = { eaId: string; playerId: string; birthDate: string | null; gameAvailable?: boolean }
export type NativeInput = { version: string; sha256: string; schemaHash: string; detectedAt: string; expectedPlayers: number; complete: boolean; tables: NativeTable[] }
export function weeklyCheckDue(lastSuccess: string | null, now: Date, manual = false) {
  if (!Number.isFinite(now.getTime()) || lastSuccess !== null && !Number.isFinite(Date.parse(lastSuccess))) throw Error('EA_WEEKLY_INVALID_TIME')
  return manual || lastSuccess === null || now.getTime() - Date.parse(lastSuccess) >= EA_CHECK_INTERVAL_MS
}
export function gameRemovalLabel(locale: 'pt' | 'en') {
  return locale === 'pt' ? 'Não está mais no EA FC 27.' : 'No longer available in EA FC 27.'
}
export function nativeTable(input: NativeInput, name: string) {
  const tables = input.tables.filter(t => t.name === name)
  if (tables.length !== 1) throw Error('EA_WEEKLY_REQUIRED_TABLE:' + name)
  return tables[0].records
}
function unique(rows: NativeRow[], field: string) {
  const map = new Map(rows.map(r => [String(r[field]), r]))
  if (map.size !== rows.length || rows.some(r => !/^[1-9]\d*$/.test(String(r[field])))) throw Error('EA_WEEKLY_DUPLICATE_OR_INVALID_ID')
  return map
}
export function nativeWeeklySnapshot(input: NativeInput): RosterSnapshot {
  const raw = nativeTable(input, 'players'), rawById = unique(raw, 'playerid')
  if (!input.complete || input.expectedPlayers !== raw.length || !raw.length) throw Error('EA_WEEKLY_INCOMPLETE_SOURCE')
  const names = new Map([...(input.tables.find(t=>t.name==='playernames')?.records??[]),...nativeTable(input, 'dcplayernames')].map(n => [n.nameid, String(n.name)]))
  const links = nativeTable(input, 'teamplayerlinks'), leagues = nativeTable(input, 'leagueteamlinks')
  const teams = unique(nativeTable(input, 'teams'), 'teamid')
  const byPlayer = new Map<string, NativeRow[]>()
  for (const row of links) byPlayer.set(String(row.playerid), [...(byPlayer.get(String(row.playerid)) ?? []), row])
  const leagueByTeam = new Map<string, number[]>()
  for (const row of leagues) leagueByTeam.set(String(row.teamid), [...(leagueByTeam.get(String(row.teamid)) ?? []), Number(row.leagueid)])
  const players = trackCareerReaderPlayers(raw.filter(p => p.gender === 0)).map(p => {
    const row = rawById.get(p.eaId)!
    p.fields.positions = [1, 2, 3, 4, 5, 6, 7].map(n => row['preferredposition' + n]).filter(n => typeof n === 'number' && n >= 0) as number[]
    const common = names.get(row.commonnameid), first = names.get(row.firstnameid), last = names.get(row.lastnameid)
    if (common || first || last) p.fields.name = common || [first, last].filter(Boolean).join(' ')
    // Preserve every membership; never select the first team as a presumed club.
    p.fields.club = (byPlayer.get(p.eaId) ?? []).map(l => ({ eaTeamId: Number(l.teamid), name: teams.get(String(l.teamid))?.teamname ?? null, jerseyNumber: l.jerseynumber })).sort((a,b) => a.eaTeamId - b.eaTeamId)
    p.fields.league = [...new Set((byPlayer.get(p.eaId) ?? []).flatMap(l => leagueByTeam.get(String(l.teamid)) ?? []))].sort((a,b) => a-b)
    return p
  })
  return makeRosterSnapshot({ scope: { edition: 'FC27', kind: 'SQUADS', platform: 'pc64', population: 'MEN', lineage: 'official-main-pc64' }, fileSha256: input.sha256, rosterVersion: input.version, updatedAt: null, detectedAt: input.detectedAt, proof: { complete: true, expectedPlayers: players.length, parserValidated: true, errors: [] }, players })
}

export function prepareWeeklyCatalog(previous: NativeInput, current: NativeInput, catalogue: CatalogueIdentity[], earlierOfficialIds: string[] = []) {
  if (!/^\d+$/.test(previous.version) || !/^\d+$/.test(current.version) || Number(current.version) < Number(previous.version) || current.schemaHash !== previous.schemaHash) throw Error('EA_WEEKLY_VERSION_OR_SCHEMA_REVIEW')
  const beforeRows = unique(nativeTable(previous, 'players'), 'playerid'), afterRows = unique(nativeTable(current, 'players'), 'playerid')
  const previousSnapshot = nativeWeeklySnapshot(previous), snapshot = nativeWeeklySnapshot(current)
  const diff = compareRosterSnapshots(previousSnapshot, snapshot, { everSeen: earlierOfficialIds, anchors: {} })
  if (!diff.accepted) throw Error('EA_WEEKLY_SOURCE_REJECTED:' + diff.reason)
  const cat = new Map<string, CatalogueIdentity[]>()
  for (const p of catalogue) cat.set(p.eaId, [...(cat.get(p.eaId) ?? []), p])
  const players = new Map(snapshot.players.map(p => [p.eaId, p]))
  const fieldCounts: Record<string, number> = {}, rawChanges: {eaId:string;fields:string[]}[] = []
  const structural = compareNativeTables(previous,current)
  for (const [id, now] of afterRows) {
    const old = beforeRows.get(id)
    if (now.gender !== 0 || !old) continue
    const fields = [...(structural.changedPlayers.get(id) ?? [])].sort()
    if (fields.length) rawChanges.push({eaId:id,fields})
    for (const k of fields) fieldCounts[k] = (fieldCounts[k] ?? 0) + 1
  }
  const supplemental = new Map(rawChanges.map(r=>[r.eaId,r.fields]))
  // The established tracker intentionally selects public core fields. Native
  // physique, nationality, equipment and all other raw changes must also queue.
  const coreCounts={...diff.counts}
  for(const change of diff.changes)if(change.action==='UNCHANGED'&&supplemental.has(change.eaId)){
    change.action='UPDATED';diff.counts.UNCHANGED--;diff.counts.UPDATED++
  }
  const plan = diff.changes.filter(c => c.action !== 'UNCHANGED').map(change => {
    const matches = cat.get(change.eaId) ?? [], native = players.get(change.eaId), raw = afterRows.get(change.eaId)
    const conflict = change.action === 'CONFLICT' || matches.length > 1 || !!(native?.birthDate && matches[0]?.birthDate && native.birthDate !== matches[0].birthDate)
    const action = change.action === 'ADDED' && matches[0]?.gameAvailable === false ? 'RETURNED' : change.action
    const isAddition=action==='ADDED'||action==='RETURNED'
    const queues = native && isAddition ? ['REAL_DATA_INDEPENDENT', 'OFFICIAL_INDIVIDUAL_PORTRAIT', 'CONFIRMED_CLUB_LEAGUE_AND_ASSET_BINDINGS', 'SOURCE_VERSION_COMPATIBILITY_FOR_BODY_AND_ACCELERATE', 'ECONOMIC_UNITS_AND_EXISTING_WRITER'].map(kind => ({ eaId:change.eaId, kind, status:'PENDING_REUSE_EXISTING_PIPELINE' })) : []
    return { eaId: change.eaId, playerId: matches.length === 1 ? matches[0].playerId : null, action, identityStatus: conflict ? 'REVIEW' : native?.birthDate ? 'EA_ID_BIRTH_ANCHORED' : 'REVIEW',
      status: conflict ? 'HELD_IDENTITY' : 'PREPARED_NOT_PUBLISHED', sourceVersion: current.version, sourceHash: current.sha256,
      fields: change.fields, nativeChangedFields:supplemental.get(change.eaId)??[], rawNative: raw ?? null, queues,
      removal: action === 'REMOVED' ? { gameAvailable:false, keepProfile:true,keepUrl:true,keepPhoto:true,keepFavorites:true,keepHistory:true,keepLastGameData:true,realStatusUnchanged:true,pt:gameRemovalLabel('pt'),en:gameRemovalLabel('en') } : null,
      databaseWriteAllowed:false, deleteAllowed:false, economicOverwriteAllowed:false, realOverwriteAllowed:false }
  })
  return { snapshot, previousSnapshot, diff, coreCounts, plan, rawChanges, fieldCounts,
    nativeStructural: {changedTables:structural.changedTables,schemaDifferences:structural.schemaDifferences,tables:structural.tables},
    rollback: { expectedCurrentSnapshotId:snapshot.id, previousSnapshotId:previousSnapshot.id, strategy:'RESTORE_GAME_SELECTION_KEEP_HISTORY_AND_REAL', databaseWrites:0 },
    exactSourceCounts:{before:previous.expectedPlayers,after:current.expectedPlayers},
    returnClassification:earlierOfficialIds.length?'PROVIDED_OFFICIAL_HISTORY':'FIRST_ADDITION_VS_RETURN_NOT_FULLY_PROVEN_WITH_ONLY_TWO_SNAPSHOTS',
    publicationStatus:'REQUIRES_PRODUCTION_PREFLIGHT_AND_FINAL_ACTIVATION_APPROVAL', databaseWrites:0 }
}
