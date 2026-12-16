import path from 'node:path'
import { prepareNativeLifecycle, cachedLifecycleHandlers, prepareDailyRealQueue } from '../services/catalogLifecyclePreparation'
import { readLifecycleState, reconcileLifecycle, confirmLifecycleReconciliation, rollbackLifecycleGame } from '../services/catalogLifecycleStore'
import { runCatalogEnrichment } from '../services/catalogEnrichmentWorker'
import { readLifecyclePlayer } from '../services/catalogLifecycle'

/** Local files only: no secrets, database client, network, scheduler activation or deployment. */
async function main() {
  const [mode, directory, ...args] = process.argv.slice(2)
  if (!directory) throw Error('Usage: runCatalogLifecycle.mts stage|status|player|daily|drain-cache|reconcile|confirm-reconcile|rollback STORAGE [arguments]')
  const root = path.resolve(directory), now = new Date().toISOString()
  switch (mode) {
    case 'stage': {
      if (args.length !== 3) throw Error('stage STORAGE BASELINE_NATIVE_JSON CURRENT_NATIVE_JSON CATALOGUE_IDENTITIES_JSON')
      return prepareNativeLifecycle(root, ...args.map(file => path.resolve(file)) as [string, string, string], now)
    }
    case 'daily': return { changed: (await prepareDailyRealQueue(root, now)).changed, productionWrites: 0 }
    case 'drain-cache': {
      if (args.length !== 2) throw Error('drain-cache STORAGE CACHE_DIRECTORY MAX_TASKS')
      return runCatalogEnrichment(root, await cachedLifecycleHandlers(root, path.resolve(args[0]), now), now, Number(args[1]))
    }
    case 'reconcile': return reconcileLifecycle(root)
    case 'player': {
      if (args.length !== 3 || !/^[1-9]\d*$/.test(args[0]) || !/^[a-f0-9]{64}$/.test(args[1]) || args[2] !== 'pt' && args[2] !== 'en') throw Error('player STORAGE EA_ID SCOPE_HASH pt|en')
      return readLifecyclePlayer(await readLifecycleState(root), args[0], args[1], args[2])
    }
    case 'confirm-reconcile': {
      if (args.length !== 1) throw Error('confirm-reconcile STORAGE EXPECTED_STATE_SHA256')
      return { status: await confirmLifecycleReconciliation(root, args[0]), productionWrites: 0 }
    }
    case 'rollback': {
      if (args.length !== 3) throw Error('rollback STORAGE EXPECTED_REVISION TARGET_REVISION_SHA256 SCOPE_HASH')
      const result = await rollbackLifecycleGame(root, Number(args[0]), args[1], args[2], now)
      return { changed: result.changed, hash: result.hash, productionWrites: 0 }
    }
    case 'status': {
      const state = await readLifecycleState(root)
      return { revision: state.revision, players: Object.keys(state.players).length, streams: Object.entries(state.streams).map(([scope, s]) => ({ scope, edition: s.head.scope.edition, version: s.head.rosterVersion, current: Object.values(s.game).filter(p => p.available).length, removedPreserved: Object.values(s.game).filter(p => !p.available).length })), tasks: Object.values(state.tasks).reduce<Record<string, number>>((out, t) => { out[t.status] = (out[t.status] ?? 0) + 1; return out }, {}), budget: state.budget, productionWrites: 0 }
    }
    default: throw Error('Unknown local lifecycle command')
  }
}
main().then(result => console.log(JSON.stringify(result))).catch(e => { console.error(e instanceof Error ? e.message : 'LIFECYCLE_FAILED'); process.exitCode = 1 })
