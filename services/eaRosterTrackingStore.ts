import fs from 'node:fs/promises'
import path from 'node:path'
import { writeExclusiveDurable, publishRedStarReceipt as publishAtomicReceipt } from './redStarReceipt'
import { compareRosterSnapshots, emptyTrackingHistory, makeRosterSnapshot, prepareRosterIntegration, trackingHash, trackingScopeKey,
  type RosterSnapshot, type TrackingHistory } from '../lib/eaRosterTracking'

type Stream = { snapshotId: string; detectedAt: string; history: TrackingHistory }
type State = { version: 1; streams: Record<string, Stream> }
export type TrackingDashboard = {
  priorityPopulation?:{version:2;eligible:number;registered:number;newEligible:number;outsidePriority:number;byCategory:Record<string,number>;womenDeferred:number;sourceSnapshot:string}
  processingScope?:'MEN'|'MIXED_ARCHIVE'
  maleCoverage?:{rosterMen:number;corroboratedReal:number;registeredCorroborated:number;pendingInclusions:number;identityReview:number;deferredWomen:number}
  schemaVersion: 1; currentEdition: string; lastDetectedAt: string; lastSyncAt: null; status: string; snapshotId: string
  observationId: string; edition: string; kind: string; rosterVersion: string | null; updatedAt: string | null; players: number
  counts: Record<string, number>; changedFields: Record<string, number>; conflicts: { eaId: string; reason: string | null }[]
  writeEnabled: false; availabilityScope: string; coverage: { sourcePlayers: number; matchedCatalogue: number; missingCatalogue: number } | null
}
const read = async <T>(file: string): Promise<T> => JSON.parse(await fs.readFile(file, 'utf8')) as T
async function readOr<T>(file: string, fallback: T): Promise<T> { try { return await read<T>(file) } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return fallback; throw e } }
async function immutable(file: string, value: unknown) {
  const bytes = JSON.stringify(value)
  try { await writeExclusiveDurable(file, bytes) } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e; if (await fs.readFile(file, 'utf8') !== bytes) throw Error('EA_TRACKING_IMMUTABLE_COLLISION') }
}
/** Files are worker checkpoints, not a second catalogue or an automatic DB writer. */
export async function trackSnapshot(root: string, snapshot: RosterSnapshot, currentEdition: string,
  catalogue?: readonly { eaId: string; playerId: string; birthDate: string | null }[],maleCoverage?:TrackingDashboard['maleCoverage']) {
  if(maleCoverage&&(snapshot.scope.population!=='MEN'||maleCoverage.rosterMen!==snapshot.players.length||Object.values(maleCoverage).some(v=>!Number.isSafeInteger(v)||v<0)||maleCoverage.corroboratedReal+maleCoverage.identityReview!==maleCoverage.rosterMen||maleCoverage.registeredCorroborated+maleCoverage.pendingInclusions!==maleCoverage.corroboratedReal))throw Error('EA_TRACKING_MALE_COVERAGE_INVALID')
  if (makeRosterSnapshot(snapshot).id !== snapshot.id) throw Error('EA_TRACKING_SNAPSHOT_HASH_MISMATCH')
  await fs.mkdir(path.join(root, 'snapshots'), { recursive: true }); await fs.mkdir(path.join(root, 'events'), { recursive: true })
  const lock = path.join(root, '.tracking-lock'); await fs.mkdir(lock) // No stale-lock deletion or unsafe automatic takeover.
  try {
    const pending = await readOr<{ status: string } | null>(path.join(root, 'pending.json'), null)
    if (pending?.status === 'PENDING') throw Error('EA_TRACKING_RECONCILIATION_REQUIRED')
    const state = await readOr<State>(path.join(root, 'state.json'), { version: 1, streams: {} }), key = trackingScopeKey(snapshot.scope), stream = state.streams[key]
    if (stream?.snapshotId === snapshot.id) return { status: 'ALREADY_OBSERVED', snapshotId: snapshot.id, databaseWrites: 0 }
    const archived = stream ? await read<RosterSnapshot>(path.join(root, 'snapshots', stream.snapshotId + '.json')) : null
    const previous = archived && stream ? { ...archived, detectedAt: stream.detectedAt } : null
    if (previous && makeRosterSnapshot(previous).id !== previous.id) throw Error('EA_TRACKING_PREVIOUS_SNAPSHOT_CORRUPT')
    const delta = compareRosterSnapshots(previous, snapshot, stream?.history ?? emptyTrackingHistory()), next = structuredClone(state)
    const plan = delta.accepted && catalogue ? prepareRosterIntegration(snapshot, delta, catalogue, currentEdition) : []
    if (delta.accepted) next.streams[key] = { snapshotId: snapshot.id, detectedAt: snapshot.detectedAt, history: delta.nextHistory }
    const observationId=trackingHash({before:trackingHash(state),snapshotId:snapshot.id,detectedAt:snapshot.detectedAt})
    const catalogueIds=catalogue?new Set(catalogue.map(c=>c.eaId)):null
    const matched=catalogueIds?snapshot.players.filter(p=>catalogueIds.has(p.eaId)).length:0
    const dashboard: TrackingDashboard = { ...(maleCoverage?{maleCoverage}:{}),processingScope:snapshot.scope.population==='MEN'?'MEN':'MIXED_ARCHIVE',schemaVersion: 1, currentEdition, lastDetectedAt: snapshot.detectedAt, lastSyncAt: null,
      status: !delta.accepted ? delta.reason! : delta.counts.CONFLICT ? 'CONFLICTS_RETAINED_APPROVAL_REQUIRED' : 'PREPARED_APPROVAL_REQUIRED', snapshotId: snapshot.id,
      observationId, edition: snapshot.scope.edition, kind: snapshot.scope.kind, rosterVersion: snapshot.rosterVersion, updatedAt: snapshot.updatedAt,
      players: snapshot.players.length, counts: delta.counts, changedFields: delta.changedFields, conflicts: delta.changes.filter(r => r.action === 'CONFLICT').slice(0,25).map(r => ({eaId:r.eaId,reason:r.reason})), writeEnabled: false,
      availabilityScope: snapshot.scope.kind === 'SQUADS' ? 'SELECTED_ROSTER_ONLY' : snapshot.scope.kind === 'CAREER_SAVE' ? 'CAREER_LINEAGE_ONLY' : 'NO_PLAYABLE_AVAILABILITY_PROOF',
      coverage: catalogue ? { sourcePlayers: snapshot.players.length, matchedCatalogue: matched, missingCatalogue:snapshot.players.length-matched } : null }
    const intent = { status: 'PENDING', beforeHash: trackingHash(state), afterHash: trackingHash(next), snapshotId: snapshot.id, accepted: delta.accepted }
    await publishAtomicReceipt(path.join(root, 'pending.json'), JSON.stringify(intent))
    const existing=await readOr<RosterSnapshot|null>(path.join(root,'snapshots',snapshot.id+'.json'),null)
    if(existing){if(makeRosterSnapshot(existing).id!==snapshot.id)throw Error('EA_TRACKING_SNAPSHOT_COLLISION')}
    else await immutable(path.join(root, 'snapshots', snapshot.id + '.json'), snapshot)
    await immutable(path.join(root, 'events', observationId + '.json'), { snapshotId:snapshot.id, previousId:delta.previousId, detectedAt:snapshot.detectedAt, accepted:delta.accepted, reason:delta.reason, counts:delta.counts, changes:delta.changes, changedFields:delta.changedFields, plan })
    await publishAtomicReceipt(path.join(root, 'state.json'), JSON.stringify(next))
    await publishAtomicReceipt(path.join(root, 'status.json'), JSON.stringify(dashboard))
    await publishAtomicReceipt(path.join(root, 'pending.json'), JSON.stringify({ ...intent, status: 'LOCAL_TRACKING_CONFIRMED', databaseWrites: 0 }))
    return { status: dashboard.status, snapshotId: snapshot.id, counts: delta.counts, accepted: delta.accepted, databaseWrites: 0 }
  } finally { await fs.rmdir(lock) }
}
/** Read-only reconciliation never retries an ingestion or touches a receipt. */
export async function reconcileTracking(root: string) {
  const pending = await read<{ status: string; beforeHash: string; afterHash: string }>(path.join(root, 'pending.json'))
  const state = await readOr<State>(path.join(root, 'state.json'), { version: 1, streams: {} }), hash = trackingHash(state)
  return { recorded: pending.status, state: hash === pending.afterHash ? 'AFTER' : hash === pending.beforeHash ? 'BEFORE' : 'DIVERGENT', writes: 0 }
}
export async function readTrackingDashboard(root: string): Promise<TrackingDashboard | null> {
  const pending = await readOr<{status:string} | null>(path.join(root,'pending.json'),null)
  if (pending?.status === 'PENDING') throw Error('EA_TRACKING_RECONCILIATION_REQUIRED')
  const file=path.join(root,'status.json');try { if ((await fs.stat(file)).size>65536) throw Error('EA_TRACKING_STATUS_TOO_LARGE') } catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e}
  return read<TrackingDashboard>(file)
}
