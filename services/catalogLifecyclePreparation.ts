import fs from 'node:fs/promises'
import path from 'node:path'
import { nativeWeeklySnapshot, nativeTable, type NativeInput, type CatalogueIdentity } from '../lib/eaWeeklyCatalog'
import { trackingHash, trackingScopeKey, type RosterSnapshot } from '../lib/eaRosterTracking'
import { stageLifecycleSnapshot, queueDailyReal, stageRealFacts, type EvidenceFact } from './catalogLifecycle'
import { mutateLifecycle, readLifecycleState } from './catalogLifecycleStore'
import type { EnrichmentHandlers } from './catalogEnrichmentWorker'

export async function prepareNativeLifecycle(root: string, baselineFile: string, currentFile: string, catalogueFile: string, now: string) {
  const identities: CatalogueIdentity[] = JSON.parse(await fs.readFile(catalogueFile, 'utf8'))
  const decode = async (file: string) => {
    const input = JSON.parse(await fs.readFile(file, 'utf8')) as NativeInput
    return { snapshot: nativeWeeklySnapshot(input), schemaHash: input.schemaHash, nativeRows: Object.fromEntries(nativeTable(input, 'players').filter(p => p.gender === 0).map(p => [String(p.playerid), p])) }
  }
  const initial = await readLifecycleState(root)
  const baseline = await decode(baselineFile)
  const current = await decode(currentFile), snapshot = current.snapshot
  if (current.schemaHash !== baseline.schemaHash) throw Error('LIFECYCLE_NATIVE_SCHEMA_CHANGED')
  let bootstrap: RosterSnapshot | null = null
  if (!Object.keys(initial.streams).length) {
    bootstrap = baseline.snapshot
    await mutateLifecycle(root, initial.revision, state => stageLifecycleSnapshot(state, bootstrap!, identities, now, { bootstrap: true, nativeRows: baseline.nativeRows }).state)
  }
  let result: ReturnType<typeof stageLifecycleSnapshot> | undefined, actions: Record<string, number> = {}
  const receipt = await mutateLifecycle(root, initial.revision + (bootstrap ? 1 : 0), local => {
    result = stageLifecycleSnapshot(local, snapshot, identities, now, { nativeRows: current.nativeRows })
    actions = result.state.events.slice(local.events.length).reduce<Record<string, number>>((counts, e) => { counts[e.action] = (counts[e.action] ?? 0) + 1; return counts }, {})
    return result.state
  })
  const state = receipt.state, scope = trackingScopeKey(snapshot.scope)
  return { status: receipt.changed ? 'LOCAL_STAGING_ADVANCED' : 'ALREADY_STAGED', revision: state.revision, snapshotId: snapshot.id, scope,
    sourceCoreCounts: result!.counts, stagedActions: actions, identityReview: result!.review, playersRetained: Object.keys(state.players).length,
    enrichmentTasks: Object.keys(state.tasks).length, bootstrapSnapshotId: bootstrap?.id ?? null, productionWrites: 0, apiCalls: 0 }
}

/** Cache packets are an explicit adapter boundary, not permission to call any provider. */
export async function cachedLifecycleHandlers(root: string, cacheDir: string, now: string): Promise<EnrichmentHandlers> {
  const available = new Set(await fs.readdir(cacheDir).catch(e => { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []; throw e }))
  const kinds = ['IDENTITY', 'NATIVE_PROFILE', 'REAL', 'ECONOMICS', 'ASSETS', 'NEW_PORTRAIT'] as const
  return Object.fromEntries(kinds.map(kind => [kind, { maxCredits: 0, available: task => available.has(task.id + '.json'), async run(task) {
    let packet: { taskId: string; eaId: string; birthDate: string; kind: string; revision: string; facts?: Record<string, EvidenceFact>; evidenceHash: string }
    try { packet = JSON.parse(await fs.readFile(path.join(cacheDir, task.id + '.json'), 'utf8')) }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return { status: 'RETRY' as const, actualCredits: 0, receiptHash: trackingHash([task.id, 'CACHE_MISSING', now]), reason: 'NO_VALIDATED_CACHE_AVAILABLE' } }
    const { evidenceHash, ...content } = packet
    const state = await readLifecycleState(root)
    if (trackingHash(content) !== evidenceHash || packet.taskId !== task.id || packet.eaId !== task.eaId || packet.kind !== kind || packet.revision !== task.revision || packet.birthDate !== state.players[task.eaId]?.birthDate) return { status: 'REVIEW' as const, actualCredits: 0, receiptHash: trackingHash(packet), reason: 'CACHE_IDENTITY_OR_HASH_CONFLICT' }
    if (kind !== 'REAL' || !packet.facts) return { status: 'REVIEW' as const, actualCredits: 0, receiptHash: evidenceHash, reason: 'EXISTING_SPECIALIZED_WRITER_REQUIRED' }
    // Do not bypass economic units, protected Current values or their existing dedicated writer.
    if (Object.keys(packet.facts).some(field => !['status', 'club', 'loan', 'statistics'].includes(field))) return { status: 'REVIEW' as const, actualCredits: 0, receiptHash: evidenceHash, reason: 'ECONOMIC_FIELDS_REQUIRE_EXISTING_WRITER' }
    const result = stageRealFacts(state, task.eaId, packet.birthDate, packet.facts, now)
    await mutateLifecycle(root, state.revision, () => result.state)
    return { status: result.review.length ? 'REVIEW' as const : 'DONE' as const, actualCredits: 0, receiptHash: evidenceHash, reason: result.review.length ? 'REAL_FACTS_HELD:' + result.review.join(',') : undefined }
  } } satisfies EnrichmentHandlers[typeof kind]]))
}

export async function prepareDailyRealQueue(root: string, now: string) {
  return mutateLifecycle(root, null, state => queueDailyReal(state, now))
}
