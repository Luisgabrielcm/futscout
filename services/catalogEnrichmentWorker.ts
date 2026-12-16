import fs from 'node:fs/promises'
import path from 'node:path'
import type { LifecycleTask, EnrichmentKind } from './catalogLifecycle'
import { lifecycleStateHash, mutateLifecycle, readLifecycleState } from './catalogLifecycleStore'

export type EnrichmentHandler = {
  maxCredits: number
  available?(task: Readonly<LifecycleTask>): boolean
  run(task: Readonly<LifecycleTask>): Promise<{ status: 'DONE' | 'RETRY' | 'REVIEW'; actualCredits: number; receiptHash: string; reason?: string; rateLimited?: boolean }>
}
export type EnrichmentHandlers = Partial<Record<EnrichmentKind, EnrichmentHandler>>

/** Sequential execution for the 8GB host. Reserve costs before I/O, never retry RUNNING blindly. */
export async function runCatalogEnrichment(root: string, handlers: EnrichmentHandlers, now: string, maxTasks: number) {
  if (!Number.isFinite(Date.parse(now)) || !Number.isSafeInteger(maxTasks) || maxTasks < 1 || maxTasks > 1000) throw Error('ENRICHMENT_BUDGET_INVALID')
  await fs.mkdir(root, { recursive: true })
  const lock = path.join(root, '.enrichment-lock'); await fs.mkdir(lock)
  try { return await drain(root, handlers, now, maxTasks) }
  finally { await fs.rmdir(lock) }
}

async function drain(root: string, handlers: EnrichmentHandlers, now: string, maxTasks: number) {
  let processed = 0, stop: string | null = null
  for (; processed < maxTasks;) {
    const state = await readLifecycleState(root)
    if (Object.values(state.tasks).some(task => task.status === 'RUNNING')) { stop = 'PENDING_PROVIDER_RECONCILIATION'; break }
    const task = Object.values(state.tasks).filter(t => ['READY', 'RETRY'].includes(t.status) && t.nextAt <= now && t.attempts < 8 && handlers[t.kind] && handlers[t.kind]?.available?.(t) !== false)
      .sort((a, b) => a.priority - b.priority || a.nextAt.localeCompare(b.nextAt) || a.id.localeCompare(b.id))[0]
    if (!task) break
    const handler = handlers[task.kind]!
    if (!Number.isSafeInteger(handler.maxCredits) || handler.maxCredits < 0) throw Error('ENRICHMENT_HANDLER_COST_INVALID')
    if (state.budget.reserved + handler.maxCredits > state.budget.limit) { stop = 'CREDIT_BUDGET_REACHED'; break }
    const claimed = await mutateLifecycle(root, state.revision, current => {
      const item = current.tasks[task.id]
      if (!['READY', 'RETRY'].includes(item.status)) throw Error('ENRICHMENT_TASK_ALREADY_CLAIMED')
      item.status = 'RUNNING'; item.attempts++; item.reservedCredits = handler.maxCredits
      current.budget.reserved += handler.maxCredits; current.revision++; return current
    })
    // Only the winner of the persistent CAS claim invokes the existing provider/cache adapter.
    let result: Awaited<ReturnType<EnrichmentHandler['run']>>
    try { result = await handler.run(Object.freeze({ ...claimed.state.tasks[task.id] })) }
    catch {
      // A thrown request might already have consumed credits: retain reservation and require evidence.
      await mutateLifecycle(root, null, current => { current.tasks[task.id].status = 'REVIEW'; current.tasks[task.id].error = 'INDETERMINATE_PROVIDER_RESULT_RECONCILE'; current.revision++; return current })
      processed++; stop = 'INDETERMINATE_PROVIDER_RESULT'; break
    }
    if (!['DONE', 'RETRY', 'REVIEW'].includes(result.status) || !Number.isSafeInteger(result.actualCredits) || result.actualCredits < 0 || result.actualCredits > handler.maxCredits || !/^[a-f0-9]{64}$/.test(result.receiptHash)) {
      // Leave RUNNING and reservation intact. No hidden replay after an invalid/billing response.
      stop = 'INVALID_RECEIPT_OR_BILLING_RECONCILE'; break
    }
    await mutateLifecycle(root, null, current => {
      const item = current.tasks[task.id]
      if (item.status !== 'RUNNING') throw Error('ENRICHMENT_CLAIM_CHANGED')
      current.budget.reserved -= item.reservedCredits - result.actualCredits
      item.reservedCredits = result.actualCredits; item.status = result.status; item.resultHash = result.receiptHash
      item.error = result.reason ?? null
      if (item.status === 'RETRY') {
        item.nextAt = new Date(Date.parse(now) + Math.min(7 * 86400000, 60000 * 2 ** (item.attempts - 1))).toISOString()
        if (item.attempts >= 8) { item.status = 'REVIEW'; item.error = 'MAX_ATTEMPTS_REACHED' }
      }
      current.revision++; return current
    })
    processed++
    if (result.rateLimited) { stop = 'PROVIDER_RATE_LIMIT'; break }
  }
  const final = await readLifecycleState(root)
  return { processed, stop, reservedOrSpentCredits: final.budget.reserved, remainingAuthorizedCredits: final.budget.limit - final.budget.reserved,
    counts: Object.values(final.tasks).reduce<Record<string, number>>((out, t) => { out[t.status] = (out[t.status] ?? 0) + 1; return out }, {}), checkpointHash: lifecycleStateHash(final), productionWrites: 0 }
}
