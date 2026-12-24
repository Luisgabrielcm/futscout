import { createHash } from 'node:crypto'
import { eaCanonicalJson as canonicalJson } from './eaCatalogSemanticSync'

export type TrackingValue = null | boolean | number | string | TrackingValue[] | { [key: string]: TrackingValue }
export type RosterKind = 'SQUADS' | 'CAREER_SAVE' | 'STATIC_DATABASE' | 'EA_RATINGS'
export type TrackingScope = { edition: string; kind: RosterKind; platform: string; population: string; lineage: string }
export type TrackedPlayer = { eaId: string; birthDate: string | null; gender: string | null; fields: Record<string, TrackingValue> }
export type RosterSnapshot = {
  schemaVersion: 1; id: string; scope: TrackingScope; fileSha256: string; contentHash: string
  rosterVersion: string | null; updatedAt: string | null; detectedAt: string
  proof: { complete: boolean; expectedPlayers: number | null; parserValidated: boolean; errors: string[] }
  players: TrackedPlayer[]
}
export type TrackingAction = 'ADDED' | 'REMOVED' | 'RETURNED' | 'UPDATED' | 'UNCHANGED' | 'CONFLICT'
export type TrackingHistory = { everSeen: string[]; anchors: Record<string, { birthDate: string | null; gender: string | null }> }
export type RosterChange = { eaId: string; action: TrackingAction; fields: { field: string; before: TrackingValue; after: TrackingValue }[]; unavailableFields: string[]; reason: string | null }
export type RosterComparison = { accepted: boolean; reason: string | null; previousId: string | null; snapshotId: string; counts: Record<TrackingAction, number>; changes: RosterChange[]; changedFields: Record<string, number>; nextHistory: TrackingHistory }
export const trackingHash = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex')
export const emptyTrackingHistory = (): TrackingHistory => ({ everSeen: [], anchors: {} })
const actions: TrackingAction[] = ['ADDED', 'REMOVED', 'RETURNED', 'UPDATED', 'UNCHANGED', 'CONFLICT']
const allowed = new Set(['name', 'club', 'league', 'position', 'positions', 'overall', 'potential', 'attributes', 'playStyles', 'roles', 'salary', 'contract', 'clause', 'statistics'])
const instant = (v: string) => Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v
const day = (v: string) => /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
function valueValid(value: TrackingValue, depth = 0): boolean {
  if (depth > 8) return false
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return typeof value !== 'string' || value.length <= 2000
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.length <= 200 && value.every(v => valueValid(v, depth + 1))
  return typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).length <= 200 && Object.entries(value).every(([k, v]) => !['__proto__', 'constructor', 'prototype'].includes(k) && valueValid(v, depth + 1))
}
export function trackingScopeKey(scope: TrackingScope) {
  if (!/^FC\d{2,3}$/.test(scope.edition) || !['SQUADS', 'CAREER_SAVE', 'STATIC_DATABASE', 'EA_RATINGS'].includes(scope.kind) ||
      [scope.platform, scope.population, scope.lineage].some(v => !v || v.length > 200)) throw Error('EA_TRACKING_SCOPE_INVALID')
  return trackingHash(scope)
}
export function makeRosterSnapshot(input: Omit<RosterSnapshot, 'id' | 'schemaVersion' | 'contentHash'>): RosterSnapshot {
  trackingScopeKey(input.scope)
  if (!/^[a-f0-9]{64}$/.test(input.fileSha256) || !instant(input.detectedAt) || input.updatedAt !== null && !instant(input.updatedAt) && !day(input.updatedAt) ||
      input.rosterVersion !== null && (!input.rosterVersion.trim() || input.rosterVersion.length > 200) || input.players.length > 100000) throw Error('EA_TRACKING_METADATA_INVALID')
  if (new Set(input.players.map(p => p.eaId)).size !== input.players.length) throw Error('EA_TRACKING_DUPLICATE_EA_ID')
  for (const p of input.players) if (!/^[1-9]\d{0,11}$/.test(p.eaId) || p.birthDate !== null && !day(p.birthDate) ||
    p.gender !== null && !['0', '1', 'MALE', 'FEMALE'].includes(p.gender) || Object.entries(p.fields).some(([k, v]) => !allowed.has(k) || !valueValid(v))) throw Error('EA_TRACKING_PLAYER_INVALID')
  const players = [...input.players].sort((a, b) => Number(a.eaId) - Number(b.eaId)), contentHash = trackingHash(players)
  // Detection time is an observation, not a new source revision or update date.
  const id = trackingHash({ schemaVersion: 1, scope: input.scope, fileSha256: input.fileSha256, contentHash,
    rosterVersion: input.rosterVersion, updatedAt: input.updatedAt, proof: input.proof })
  return { ...input, players, contentHash, schemaVersion: 1, id }
}
export function snapshotComplete(s: RosterSnapshot) {
  return s.proof.complete && s.proof.parserValidated && s.proof.errors.length === 0 &&
    Number.isSafeInteger(s.proof.expectedPlayers) && s.proof.expectedPlayers === s.players.length && s.players.length > 0
}
function leaves(fields: Record<string, TrackingValue>, prefix = ''): Map<string, TrackingValue> {
  const result = new Map<string, TrackingValue>()
  for (const [key, value] of Object.entries(fields)) {
    const field = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) for (const pair of leaves(value, field)) result.set(...pair)
    else result.set(field, value)
  }
  return result
}
export function compareRosterSnapshots(previous: RosterSnapshot | null, current: RosterSnapshot, history = emptyTrackingHistory()): RosterComparison {
  const counts = Object.fromEntries(actions.map(a => [a, 0])) as Record<TrackingAction, number>
  const result: RosterComparison = { accepted: false, reason: null, previousId: previous?.id ?? null, snapshotId: current.id, counts, changes: [], changedFields: {}, nextHistory: structuredClone(history) }
  const reject = (reason: string) => ({ ...result, reason })
  if (!snapshotComplete(current) || previous && !snapshotComplete(previous)) return reject('INCOMPLETE_OR_FAILED_SOURCE_NO_REMOVALS')
  if (previous && trackingScopeKey(previous.scope) !== trackingScopeKey(current.scope)) return reject('INCOMPATIBLE_EDITION_SOURCE_POPULATION_OR_CAREER_LINEAGE')
  const dateOrder = current.updatedAt && previous?.updatedAt && (current.updatedAt.length === previous.updatedAt.length
    ? current.updatedAt < previous.updatedAt : current.updatedAt.slice(0, 10) < previous.updatedAt.slice(0, 10))
  if (previous && (current.detectedAt < previous.detectedAt || dateOrder)) return reject('OUT_OF_ORDER_SOURCE')
  if (previous && previous.players.length >= 100 && current.players.length < previous.players.length / 2) return reject('ABNORMAL_POPULATION_DROP_REVIEW_REQUIRED')
  const before = new Map(previous?.players.map(p => [p.eaId, p]) ?? []), after = new Map(current.players.map(p => [p.eaId, p])), seen = new Set([...history.everSeen, ...before.keys()])
  const anchors = structuredClone(history.anchors)
  for (const p of previous?.players ?? []) if (!anchors[p.eaId]) anchors[p.eaId] = { birthDate: p.birthDate, gender: p.gender }
  for (const id of [...new Set([...before.keys(), ...after.keys()])].sort((a, b) => Number(a) - Number(b))) {
    const a = before.get(id), b = after.get(id), anchor = anchors[id]
    const row: RosterChange = { eaId: id, action: 'UNCHANGED', fields: [], unavailableFields: [], reason: null }
    if (!b) row.action = 'REMOVED'
    else if (anchor && (anchor.birthDate && b.birthDate && anchor.birthDate !== b.birthDate || anchor.gender && b.gender && anchor.gender !== b.gender)) {
      row.action = 'CONFLICT'; row.reason = 'CANONICAL_PERSON_FIELDS_DIFFER_NO_AUTOMATIC_REASSOCIATION'
    } else {
      const oldFields = leaves(a?.fields ?? {}), newFields = leaves(b.fields)
      row.unavailableFields = [...oldFields.keys()].filter(k => !newFields.has(k) || newFields.get(k) === null)
      // Missing or null source fields never erase an existing known value.
      for (const [field, value] of newFields) if (value !== null && canonicalJson(oldFields.get(field) ?? null) !== canonicalJson(value)) row.fields.push({ field, before: oldFields.get(field) ?? null, after: value })
      row.action = !a ? seen.has(id) ? 'RETURNED' : 'ADDED' : row.fields.length ? 'UPDATED' : 'UNCHANGED'
      seen.add(id); anchors[id] = { birthDate: anchor?.birthDate ?? b.birthDate, gender: anchor?.gender ?? b.gender }
    }
    counts[row.action]++; result.changes.push(row)
    for (const change of row.fields) result.changedFields[change.field] = (result.changedFields[change.field] ?? 0) + 1
  }
  return { ...result, accepted: true, nextHistory: { everSeen: [...seen].sort((a, b) => Number(a) - Number(b)), anchors } }
}
export function prepareRosterIntegration(snapshot: RosterSnapshot, diff: RosterComparison, catalogue: readonly { eaId: string; playerId: string; birthDate: string | null }[], currentEdition: string) {
  const byId = new Map<string, typeof catalogue[number][]>()
  const sourceById = new Map(snapshot.players.map(p => [p.eaId, p]))
  for (const p of catalogue) byId.set(p.eaId, [...(byId.get(p.eaId) ?? []), p])
  return diff.changes.filter(r => r.action !== 'UNCHANGED').map(r => {
    const local = byId.get(r.eaId) ?? [], source = sourceById.get(r.eaId), identityConflict = local.length > 1 || local[0]?.birthDate && source?.birthDate && local[0].birthDate !== source.birthDate
    const deferredWoman=source?.gender==='1',genderUnknown=source?source.gender!=='0'&&source.gender!=='1':snapshot.scope.population!=='MEN'
    const reason = !diff.accepted ? 'SOURCE_NOT_ACCEPTED' : deferredWoman?'WOMEN_DEFERRED_PRESERVE_SOURCE':genderUnknown?'GENDER_SCOPE_REVIEW':identityConflict || r.action === 'CONFLICT' ? 'IDENTITY_CONFLICT' : 'OWNER_APPROVAL_REQUIRED'
    const kind = reason !== 'OWNER_APPROVAL_REQUIRED' ? 'HOLD' : (snapshot.scope.kind === 'STATIC_DATABASE' || snapshot.scope.kind === 'EA_RATINGS') && (r.action === 'REMOVED' || r.action === 'RETURNED') ? 'HOLD_SOURCE_ONLY' : r.action === 'ADDED' && !local.length ? 'PREPARE_EXISTING_EA_IMPORT' : r.action === 'REMOVED' || r.action === 'RETURNED' ? 'PREPARE_GAME_AVAILABILITY' : 'PREPARE_EXISTING_GAME_SYNC'
    return { eaId: r.eaId, playerId: local.length === 1 ? local[0].playerId : null, action: r.action, kind, reason,
      priority:deferredWoman?'WOMEN_DEFERRED':genderUnknown?'SCOPE_REVIEW':snapshot.scope.edition === currentEdition ? 'CURRENT_EDITION_FIRST' : 'HISTORICAL_OPTIONAL',
      availabilityScope: snapshot.scope.kind === 'SQUADS' ? 'SELECTED_ROSTER_ONLY' : snapshot.scope.kind === 'CAREER_SAVE' ? 'CAREER_LINEAGE_ONLY' : 'NO_PLAYABLE_AVAILABILITY_PROOF',
      fields: r.fields.filter(f => !['salary', 'contract', 'clause', 'name'].some(k => f.field === k || f.field.startsWith(k + '.'))),
      economicsRequireExistingWriterAndSourceUnitValidation: r.fields.some(f => /^(salary|contract|clause)(\.|$)/.test(f.field)),
      databaseWriteAllowed: false, deleteAllowed: false, realUpdatesAllowed: false, marketValueUpdatesAllowed: false,
      cacheInvalidationAfterConfirmedCommit: { eaIds: [r.eaId], reuse: 'EXISTING_TRANSACTIONAL_PUBLIC_CACHE_VERSION_AND_TARGETED_TAGS' },
      rollback: 'RESTORE_PREVIOUS_GAME_SNAPSHOT_SELECTION_WITH_EXPECTED_VERSION_NOT_DELETE_HISTORY' }
  })
}
