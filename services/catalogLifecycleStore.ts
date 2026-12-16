import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { trackingHash } from '../lib/eaRosterTracking'
import { emptyLifecycle, type LifecycleState } from './catalogLifecycle'
import { publishRedStarReceipt as atomic, writeExclusiveDurable } from './redStarReceipt'

async function read<T>(file: string): Promise<T> { return JSON.parse(await fs.readFile(file, 'utf8')) }
type Pending = { status: 'PENDING' | 'CONFIRMED'; before: string; after: string; revision: number }
const digest = (bytes: string | Buffer) => createHash('sha256').update(bytes).digest('hex')
export const lifecycleStateHash = (state: LifecycleState) => digest(JSON.stringify(state))

export async function readLifecycleState(root: string): Promise<LifecycleState> {
  try {
    const state = await read<LifecycleState>(path.join(root, 'state.json'))
    if (state.schemaVersion !== 1 || !Number.isSafeInteger(state.revision) || state.revision < 0) throw Error('LIFECYCLE_STATE_INVALID')
    return state
  } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; return emptyLifecycle() }
}

/** One local atomic checkpoint; locks are never stolen. An interrupted commit requires reconciliation. */
export async function mutateLifecycle(root: string, expectedRevision: number | null,
  work: (state: LifecycleState) => LifecycleState | Promise<LifecycleState>) {
  await fs.mkdir(root, { recursive: true })
  const lock = path.join(root, '.lifecycle-lock'); await fs.mkdir(lock)
  try {
    const pendingFile = path.join(root, 'pending.json')
    try { if ((await read<Pending>(pendingFile)).status === 'PENDING') throw Error('LIFECYCLE_RECONCILIATION_REQUIRED') }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e }
    const before = await readLifecycleState(root), beforeRevision = before.revision, beforeBytes = JSON.stringify(before), beforeHash = digest(beforeBytes)
    if (expectedRevision !== null && expectedRevision !== before.revision) throw Error('LIFECYCLE_CONCURRENT_REVISION')
    const after = await work(before), afterBytes = JSON.stringify(after), afterHash = digest(afterBytes)
    if (beforeHash === afterHash) return { changed: false, state: after, hash: beforeHash }
    if (after.revision !== beforeRevision + 1) throw Error('LIFECYCLE_SINGLE_REVISION_REQUIRED')
    const history = path.join(root, 'revisions'); await fs.mkdir(history, { recursive: true })
    for (const [hash, bytes] of [[beforeHash, beforeBytes], [afterHash, afterBytes]] as const) {
      const file = path.join(history, hash + '.json')
      try { await writeExclusiveDurable(file, bytes) }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || digest(await fs.readFile(file)) !== hash) throw e }
    }
    const pending: Pending = { status: 'PENDING', before: beforeHash, after: afterHash, revision: after.revision }
    await atomic(pendingFile, JSON.stringify(pending))
    await atomic(path.join(root, 'state.json'), afterBytes)
    await atomic(pendingFile, JSON.stringify({ ...pending, status: 'CONFIRMED' }))
    return { changed: true, state: after, hash: afterHash }
  } finally { await fs.rmdir(lock) }
}

/** Read-only evidence: no automatic retry of an operation with an indeterminate result. */
export async function reconcileLifecycle(root: string) {
  const pending = await read<Pending>(path.join(root, 'pending.json')), actual = lifecycleStateHash(await readLifecycleState(root))
  for (const hash of [pending.before, pending.after]) {
    if (!/^[a-f0-9]{64}$/.test(hash) || digest(await fs.readFile(path.join(root, 'revisions', hash + '.json'))) !== hash) throw Error('LIFECYCLE_RECEIPT_HASH_MISMATCH')
  }
  return { status: actual === pending.after ? 'AFTER_CONFIRMED' : actual === pending.before ? 'BEFORE_CONFIRMED' : 'DIVERGENT', pending, actual }
}

/** Explicit recovery only after hash reconciliation; never remove an active or abandoned lock. */
export async function confirmLifecycleReconciliation(root: string, expectedHash: string) {
  const lock = path.join(root, '.lifecycle-lock'); await fs.mkdir(lock)
  try {
    const result = await reconcileLifecycle(root)
    if (result.actual !== expectedHash || result.status === 'DIVERGENT') throw Error('LIFECYCLE_RECONCILIATION_NOT_PROVEN')
    await atomic(path.join(root, 'pending.json'), JSON.stringify({ ...result.pending, status: 'CONFIRMED', reconciled: result.status }))
    return result.status
  } finally { await fs.rmdir(lock) }
}

/** Local Game selection rollback. Identity, Real observations, history and consumed budgets survive. */
export async function rollbackLifecycleGame(root: string, expectedRevision: number, revisionHash: string, scope: string, now: string) {
  if (!/^[a-f0-9]{64}$/.test(revisionHash) || !Number.isFinite(Date.parse(now))) throw Error('LIFECYCLE_ROLLBACK_REFERENCE_INVALID')
  const target = await read<LifecycleState>(path.join(root, 'revisions', revisionHash + '.json'))
  if (lifecycleStateHash(target) !== revisionHash || !target.streams[scope]) throw Error('LIFECYCLE_ROLLBACK_HASH_OR_SCOPE_INVALID')
  return mutateLifecycle(root, expectedRevision, state => {
    if (!state.streams[scope]) throw Error('LIFECYCLE_ROLLBACK_SCOPE_REQUIRED')
    if (state.streams[scope].head.id === target.streams[scope].head.id) return state
    if (Object.values(state.tasks).some(t => t.scope === scope && t.status === 'RUNNING')) throw Error('LIFECYCLE_ROLLBACK_ENRICHMENT_IN_FLIGHT')
    state.streams[scope] = target.streams[scope]
    for (const task of Object.values(state.tasks)) if (task.scope === scope && task.revision !== target.streams[scope].head.id && task.status !== 'DONE') { task.status = 'REVIEW'; task.error = 'SELECTION_ROLLED_BACK' }
    state.events.push({ id: trackingHash(['ROLLBACK', state.revision, revisionHash]), eaId: '', scope, revision: revisionHash, action: 'ROLLBACK_GAME_SELECTION', at: now, fields: [] })
    state.revision++; return state
  })
}
