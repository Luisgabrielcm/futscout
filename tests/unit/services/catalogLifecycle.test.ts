import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { makeRosterSnapshot, trackingHash, trackingScopeKey, type TrackedPlayer } from '../../../lib/eaRosterTracking'
import { emptyLifecycle, stageLifecycleSnapshot, stageRealFacts, readLifecyclePlayer, queueDailyReal, type EvidenceFact } from '../../../services/catalogLifecycle'
import { lifecycleStateHash, mutateLifecycle, readLifecycleState, reconcileLifecycle, confirmLifecycleReconciliation, rollbackLifecycleGame } from '../../../services/catalogLifecycleStore'
import { runCatalogEnrichment } from '../../../services/catalogEnrichmentWorker'
import { cachedLifecycleHandlers } from '../../../services/catalogLifecyclePreparation'

const now = '2026-12-16T00:00:00.000Z'
const player = (eaId: string, overall = 60): TrackedPlayer => ({ eaId, birthDate: '2000-01-01', gender: '0', fields: { name: 'Player ' + eaId, overall, potential: 80, club: [1], salary: { raw: 100, currency: null } } })
const snapshot = (version: string, players: TrackedPlayer[], edition = 'FC27') => makeRosterSnapshot({ scope: { edition, kind: 'SQUADS', population: 'MEN', platform: 'pc64', lineage: 'official-main-pc64' }, fileSha256: trackingHash(version + edition), rosterVersion: version, updatedAt: null, detectedAt: now, proof: { complete: true, expectedPlayers: players.length, parserValidated: true, errors: [] }, players })
const fact = (value: string, date = now): EvidenceFact => ({ value, effectiveAt: date, source: 'test-evidence', url: 'https://evidence.example/player/1', evidenceHash: 'a'.repeat(64), commercialUse: true, identityConfirmed: true })
async function temporary(work: (root: string) => Promise<void>) { const root = await fs.mkdtemp(path.join(os.tmpdir(), 'futscout-lifecycle-')); try { await work(root) } finally { await fs.rm(root, { recursive: true, force: true }) } }

test('add/update/remove/return preserve identity, URL, last Game economics and independent Real retirement', () => {
  const first = snapshot('1199', [player('1'), player('2')]), scope = trackingScopeKey(first.scope)
  let state = stageLifecycleSnapshot(emptyLifecycle(), first, [{ eaId: '1', playerId: 'existing-1', birthDate: '2000-01-01', slug: 'original-url' }], now).state
  state = stageRealFacts(state, '1', '2000-01-01', { status: fact('RETIRED') }, now).state
  const second = snapshot('1202', [player('2', 65), player('3')])
  state = stageLifecycleSnapshot(state, second, [], now).state
  const removed = readLifecyclePlayer(state, '1', scope, 'pt')!
  assert.equal(removed.slug, 'original-url'); assert.equal(removed.playerId, 'existing-1')
  assert.equal(removed.game?.available, false); assert.equal(removed.game?.lastDataVersion, '1199')
  assert.equal(removed.game?.removalLabel, 'Não está mais no EA FC 27.')
  assert.equal(removed.game?.fields.overall, 60); assert.deepEqual(removed.game?.fields.salary, { raw: 100, currency: null })
  assert.equal(state.players['1'].real.status.value, 'RETIRED')
  const portraitCount = Object.values(state.tasks).filter(t => t.eaId === '1' && t.kind === 'NEW_PORTRAIT').length
  state = stageLifecycleSnapshot(state, snapshot('1203', [player('1'), player('2', 65), player('3')]), [], now).state
  assert.equal(state.players['1'].playerId, 'existing-1'); assert.equal(state.players['1'].real.status.value, 'RETIRED')
  assert.equal(state.events.filter(e => e.eaId === '1').at(-1)?.action, 'RETURNED')
  assert.equal(Object.values(state.tasks).filter(t => t.eaId === '1' && t.kind === 'NEW_PORTRAIT').length, portraitCount)
  assert.equal(state.streams[scope].game['2'].fields.overall, 65)
})

test('incomplete/failed, duplicate, wrong edition and mass-drop sources never remove players', () => {
  const first = snapshot('1199', Array.from({ length: 100 }, (_, i) => player(String(i + 1))))
  const state = stageLifecycleSnapshot(emptyLifecycle(), first, [], now, { bootstrap: true }).state
  const incomplete = snapshot('1202', [player('1')]); incomplete.proof.complete = false
  assert.throws(() => stageLifecycleSnapshot(state, incomplete, [], now), /REQUIRED/)
  assert.throws(() => stageLifecycleSnapshot(state, snapshot('1202', [player('1')]), [], now), /ABNORMAL_POPULATION_DROP/)
  assert.throws(() => stageLifecycleSnapshot(state, snapshot('1202', Array.from({ length: 100 }, (_, i) => player(String(i + 101)))), [], now), /ABNORMAL_REMOVALS/)
  assert.throws(() => snapshot('1202', [player('1'), player('1')]), /DUPLICATE/)
  assert.equal(Object.values(state.streams)[0].game['2'].available, true)
  const future = stageLifecycleSnapshot(state, snapshot('1', [player('1')], 'FC28'), [], now).state
  assert.equal(Object.keys(future.streams).length, 2)
  assert.equal(future.streams[trackingScopeKey(first.scope)].game['2'].available, true)
})

test('identity mismatch and internal ID collisions are held, valid players continue', () => {
  const source = snapshot('1199', [player('1'), player('2'), player('3')])
  const result = stageLifecycleSnapshot(emptyLifecycle(), source, [{ eaId: '1', playerId: 'duplicate', birthDate: '2000-01-01' }, { eaId: '2', playerId: 'duplicate', birthDate: '2000-01-01' }], now)
  assert.deepEqual(result.review, ['1', '2']); assert.equal(Object.keys(result.state.players).length, 1)
  assert.equal(result.state.players['3'].birthDate, '2000-01-01')
})

test('idempotency, raw physique-only changes, bootstrap, known profiles never request old portraits', () => {
  const first = snapshot('1199', [player('1')]), identities = [{ eaId: '1', playerId: 'id1', birthDate: '2000-01-01' }]
  const state = stageLifecycleSnapshot(emptyLifecycle(), first, identities, now, { bootstrap: true, nativeRows: { '1': { weight: 70 } } }).state
  assert.equal(Object.keys(state.tasks).length, 0)
  assert.equal(stageLifecycleSnapshot(state, first, identities, now).state, state)
  const result = stageLifecycleSnapshot(state, snapshot('1202', [player('1')]), identities, now, { nativeRows: { '1': { weight: 71 } } }).state
  assert.equal(result.events.at(-1)?.action, 'UPDATED'); assert.equal(Object.values(result.tasks)[0].kind, 'NATIVE_PROFILE')
  assert.equal(Object.values(result.tasks).filter(t => t.kind === 'NEW_PORTRAIT').length, 0)
})

test('identity exceptions retain the canonical birth date and apply only to the exact proven roster date', () => {
  const known = [{ eaId: '1', playerId: 'known', birthDate: '2000-01-02' }]
  const exception = { eaId: '1', canonicalBirthDate: '2000-01-02', sourceBirthDate: '2000-01-01', evidenceRef: 'a'.repeat(64) }
  const first = stageLifecycleSnapshot(emptyLifecycle(), snapshot('1199', [player('1')]), known, now, { identityExceptions: [exception] })
  assert.equal(first.state.players['1'].birthDate, '2000-01-02')
  const next = stageLifecycleSnapshot(first.state, snapshot('1202', [player('1', 70)]), known, now)
  assert.deepEqual(next.review, [])
  const conflict = stageLifecycleSnapshot(next.state, snapshot('1203', [{ ...player('1'), birthDate: '2000-01-03' }]), known, now)
  assert.deepEqual(conflict.review, ['1'])
  assert.equal(conflict.state.players['1'].playerId, 'known')
})

test('Real transfer, loan, retirement and reactivation require dated evidence; older/empty/conflicting data do not erase valid facts', () => {
  let state = stageLifecycleSnapshot(emptyLifecycle(), snapshot('1199', [player('1')]), [], now).state
  state = stageRealFacts(state, '1', '2000-01-01', { club: fact('Club A'), status: fact('ACTIVE') }, now).state
  const invalid = stageRealFacts(state, '1', '2000-01-01', { club: fact('Club B'), status: fact(null as unknown as string), loan: { ...fact('Club X'), commercialUse: false } }, now)
  assert.equal(invalid.state, state); assert.equal(invalid.review.length, 3)
  assert.equal(stageRealFacts(state, '1', '2000-01-01', { club: fact('Old', '2026-01-01T00:00:00.000Z') }, now).changed.length, 0)
  const later = '2026-12-17T00:00:00.000Z'
  state = stageRealFacts(state, '1', '2000-01-01', { club: fact('Club B', later), loan: fact('CONFIRMED', later), status: fact('RETIRED', later) }, later).state
  const next = '2026-12-18T00:00:00.000Z'
  state = stageRealFacts(state, '1', '2000-01-01', { status: fact('ACTIVE', next) }, next).state
  assert.equal(state.players['1'].real.status.value, 'ACTIVE')
  assert.deepEqual(Object.values(state.streams)[0].game['1'].fields.club, [1])
  assert.throws(() => stageRealFacts(state, '1', '2001-01-01', {}, now), /IDENTITY/)
})

test('daily Real queue is persistent and deduplicated, independent from Game removal', () => {
  const state = stageLifecycleSnapshot(emptyLifecycle(), snapshot('1199', [player('1')]), [], now, { bootstrap: true }).state
  const daily = queueDailyReal(state, now)
  assert.equal(Object.keys(daily.tasks).length, 1); assert.equal(queueDailyReal(daily, now), daily)
  assert.equal(queueDailyReal(daily, '2026-12-17T00:00:00.000Z'), daily)
})

test('local checkpoints, CAS, reconciliation and rollback preserve historical identities and Real', async () => temporary(async root => {
  const first = snapshot('1199', [player('1')]), scope = trackingScopeKey(first.scope)
  const receipt = await mutateLifecycle(root, 0, state => stageLifecycleSnapshot(state, first, [], now, { bootstrap: true }).state)
  const updated = await mutateLifecycle(root, 1, state => stageLifecycleSnapshot(state, snapshot('1202', [player('1'), player('2')]), [], now).state)
  await assert.rejects(() => mutateLifecycle(root, 1, state => state), /CONCURRENT_REVISION/)
  assert.equal((await reconcileLifecycle(root)).status, 'AFTER_CONFIRMED')
  await rollbackLifecycleGame(root, updated.state.revision, receipt.hash, scope, now)
  const restored = await readLifecycleState(root)
  assert.equal(restored.streams[scope].head.id, first.id); assert(restored.players['2'])
  assert(restored.events.some(e => e.action === 'ROLLBACK_GAME_SELECTION'))
  const pendingFile = path.join(root, 'pending.json'), pending = JSON.parse(await fs.readFile(pendingFile, 'utf8'))
  await fs.writeFile(pendingFile, JSON.stringify({ ...pending, status: 'PENDING' }))
  await assert.rejects(() => mutateLifecycle(root, null, state => state), /RECONCILIATION/)
  await confirmLifecycleReconciliation(root, lifecycleStateHash(restored))
  await fs.mkdir(path.join(root, '.lifecycle-lock'))
  await assert.rejects(() => mutateLifecycle(root, null, state => state), /EEXIST/)
  await fs.rmdir(path.join(root, '.lifecycle-lock'))
}))

test('queue claims before I/O, respects credit budget, backoff and stops on 429', async () => temporary(async root => {
  await mutateLifecycle(root, 0, state => { const result = stageLifecycleSnapshot(state, snapshot('1199', [player('1')]), [], now).state; result.budget.limit = 1; return result })
  let calls = 0
  const handlers = { NATIVE_PROFILE: { maxCredits: 1, async run() { calls++; const running = Object.values((await readLifecycleState(root)).tasks).find(t => t.kind === 'NATIVE_PROFILE')!; assert.equal(running.status, 'RUNNING'); return { status: 'RETRY' as const, actualCredits: 1, receiptHash: 'b'.repeat(64), rateLimited: true } } } }
  const result = await runCatalogEnrichment(root, handlers, now, 20)
  assert.equal(calls, 1); assert.equal(result.stop, 'PROVIDER_RATE_LIMIT'); assert.equal(result.remainingAuthorizedCredits, 0)
  assert.equal((await runCatalogEnrichment(root, handlers, now, 20)).processed, 0)
  assert.equal((await runCatalogEnrichment(root, handlers, '2026-12-17T00:00:00.000Z', 20)).stop, 'CREDIT_BUDGET_REACHED')
}))

test('indeterminate handler failures are not replayed and unused authorization is not silently refunded', async () => temporary(async root => {
  await mutateLifecycle(root, 0, state => { const result = stageLifecycleSnapshot(state, snapshot('1199', [player('1')]), [], now).state; result.budget.limit = 1; return result })
  let calls = 0
  const handlers = { NATIVE_PROFILE: { maxCredits: 1, async run(): Promise<never> { calls++; throw Error('transport') } } }
  const result = await runCatalogEnrichment(root, handlers, now, 1)
  assert.equal(result.stop, 'INDETERMINATE_PROVIDER_RESULT'); assert.equal(result.reservedOrSpentCredits, 1)
  await runCatalogEnrichment(root, handlers, now, 1); assert.equal(calls, 1)
}))

test('cached Real evidence is consumed offline; economic and image writers cannot be bypassed', async () => temporary(async root => {
  await mutateLifecycle(root, 0, state => stageLifecycleSnapshot(state, snapshot('1199', [player('1')]), [], now).state)
  const before = await readLifecycleState(root)
  const absent = await runCatalogEnrichment(root, await cachedLifecycleHandlers(root, root, now), now, 10)
  assert.equal(absent.processed, 0); assert.equal((await readLifecycleState(root)).revision, before.revision)
  const task = Object.values((await readLifecycleState(root)).tasks).find(t => t.kind === 'REAL')!
  const content = { taskId: task.id, eaId: '1', birthDate: '2000-01-01', kind: 'REAL', revision: task.revision, facts: { status: fact('ACTIVE') } }
  await fs.writeFile(path.join(root, task.id + '.json'), JSON.stringify({ ...content, evidenceHash: trackingHash(content) }))
  await runCatalogEnrichment(root, { REAL: (await cachedLifecycleHandlers(root, root, now)).REAL }, now, 1)
  const final = await readLifecycleState(root)
  assert.equal(final.players['1'].real.status.value, 'ACTIVE'); assert.equal(final.tasks[task.id].status, 'DONE'); assert.equal(final.budget.reserved, 0)
}))
