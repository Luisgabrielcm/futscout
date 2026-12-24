import test from 'node:test';
import assert from 'node:assert/strict';
import type { PoolClient } from 'pg';
import { authenticateFrozenPointers, captureFrozenRootBaseline, assertExactFrozenPointerTuples, prepareFrozenRootGuard, assertFrozenRootGuard, requirePublicationRootGuard, rollbackPreservingPrimary } from '../../../services/clubRootBaseline';
import { jointHash } from '../../../lib/jointTransferContexts';
import { realGamePolicyHash } from '../../../lib/realGameProjection';
const pointer = (eaId: string, visibility = 'PUBLIC') => ({ eaId, selectionVersion: 1, revisionId: 'revision-' + eaId, decisionReference: 'reviewed', payloadHash: 'a'.repeat(64), snapshotId: 'snapshot', snapshotHash: 'b'.repeat(64), revisionEaId: eaId, rosterId: 'snapshot', playerId: 'player-' + eaId, visibility });
const row = pointer('10');
const entry = { eaId: row.eaId, selectionVersion: row.selectionVersion, revisionId: row.revisionId, decisionReference: row.decisionReference, payloadHash: row.payloadHash, snapshotId: row.snapshotId, snapshotHash: row.snapshotHash };
const expectedRoot = jointHash({ version: 2, policyHash: realGamePolicyHash, entries: [entry] });
const request = { scopeEaIds: ['10'], expectedRoot, databaseClusterId: 'isolated', databaseOid: '1', frozenTuples: [row, pointer('20', 'STAGING')] };

test('authenticates the full approved root while sealing outside-index selections independently', () => {
  const a = authenticateFrozenPointers([row, pointer('20', 'STAGING')], request);
  const changed = { ...pointer('20', 'STAGING'), decisionReference: 'another-exact-decision' };
  const b = authenticateFrozenPointers([row, changed], request);
  assert.equal(a.root, expectedRoot); assert.equal(a.externalTuples, 1); assert.notEqual(a.allTuplesHash, b.allTuplesHash);
});
test('root, scope, cross-player reference and hidden in-scope changes are never silently accepted', () => {
  assert.throws(() => authenticateFrozenPointers([{ ...row, decisionReference: 'changed' }], request), /JOINT_APPROVED_INDEX_CHANGED/);
  assert.throws(() => authenticateFrozenPointers([], request), /REAL_ROOT_BASELINE_SCOPE_CHANGED/);
  assert.throws(() => authenticateFrozenPointers([{ ...row, visibility: 'STAGING' }], request), /REAL_ROOT_BASELINE_SCOPE_CHANGED/);
  assert.throws(() => authenticateFrozenPointers([row, { ...pointer('20'), revisionEaId: '21' }], request), /REAL_ROOT_BASELINE_TUPLE_INVALID/);
  assert.throws(() => authenticateFrozenPointers([row, row], request), /REAL_ROOT_BASELINE_TUPLE_INVALID/);
});
function database() {
  const calls: string[] = [], state = { backend: 123, oid: '77', witness: false };
  const db = { query: async (sql: string) => { calls.push(sql); if (sql.includes('pg_control_system')) return { rows: [{ cluster: 'isolated', oid: '1', backend: 123 }] }; if (sql.includes('FROM unnest')) return { rows: [{ name: 'EaRosterReference', oid: '1' }, { name: 'Player', oid: '2' }, { name: 'PlayerClubContextRevision', oid: '3' }, { name: 'PlayerClubContextSelection', oid: '4' }] }; if (sql.startsWith('SELECT to_regclass')) return { rows: [{ oid: '77' }] }; if (sql.startsWith('SELECT * FROM pg_temp')) return { rows: [row, pointer('20', 'STAGING')] }; if (sql.startsWith('SELECT pg_backend_pid')) return { rows: [{ backend: state.backend, oid: state.oid }] }; if (sql.includes('FULL OUTER JOIN')) return { rows: state.witness ? [{ eaId: '20' }] : [] }; return { rows: [], rowCount: 0 }; } };
  return { db: db as unknown as PoolClient, calls, state };
}
test('root computation finishes after preparation COMMIT; writer uses exact full outer comparison under source locks', async () => {
  const { db, calls, state } = database(), guard = await prepareFrozenRootGuard(db, request);
  assert.equal(guard.root, expectedRoot); assert(Object.isFrozen(guard)); assert(calls.includes('COMMIT'));
  const transactionStart = calls.length;
  const result = await assertFrozenRootGuard(db, guard); assert.equal(result.totalTuples, 2);
  const transactionCalls = calls.slice(transactionStart);
  assert(transactionCalls.findIndex(sql => sql.startsWith('LOCK TABLE')) < transactionCalls.findIndex(sql => sql.startsWith('SELECT')));
  assert(calls.some(sql => sql.startsWith('LOCK TABLE') && sql.includes('IN SHARE MODE')));
  assert(calls.some(sql => sql.includes('WITH actual AS MATERIALIZED (') && sql.includes('FULL OUTER JOIN') && sql.includes('IS DISTINCT FROM') && sql.includes('COLLATE "C"')));
  state.witness = true;
  await assert.rejects(() => assertFrozenRootGuard(db, guard), e => (e as Error).message === 'REAL_GAME_POINTER_BASELINE_CHANGED' && (e as { conflictEaId?: string }).conflictEaId === '20');
});
test('a forged guard, another connection, a changed backend or replaced temporary relation aborts', async () => {
  const { db, state } = database(), guard = await prepareFrozenRootGuard(db, request);
  await assert.rejects(() => assertFrozenRootGuard(db, { ...guard }), /REAL_ROOT_BASELINE_SESSION_CHANGED/);
  await assert.rejects(() => assertFrozenRootGuard(database().db, guard), /REAL_ROOT_BASELINE_SESSION_CHANGED/);
  state.backend++; await assert.rejects(() => assertFrozenRootGuard(db, guard), /REAL_ROOT_BASELINE_SESSION_CHANGED/);
  state.backend--; state.oid = '78'; await assert.rejects(() => assertFrozenRootGuard(db, guard), /REAL_ROOT_BASELINE_SESSION_CHANGED/);
});
test('publication cannot omit the authenticated guard, including unknown database identities', async () => {
  const db = { query: async () => ({ rows: [{ cluster: 'unknown' }] }) } as unknown as PoolClient;
  await assert.rejects(() => requirePublicationRootGuard(db), /REAL_ROOT_BASELINE_REQUIRED/);
});
test('uncertain read timeout closes the session without another SQL command', async () => {
  let queried = false, destroyed = false;
  const db = { query: async () => { queried = true; }, connection: { stream: { destroyed: false, destroy: () => { destroyed = true; } } } } as unknown as PoolClient;
  await rollbackPreservingPrimary(db, Error('Query read timeout')); assert(destroyed); assert.equal(queried, false);
});
test('rollback failure never replaces the original SQL error', async () => {
  const original = Object.assign(Error('original-cancellation'), { code: '57014', cleanupMessage: '' });
  const db = { query: async () => { throw Error('secondary-reset'); } } as unknown as PoolClient;
  await rollbackPreservingPrimary(db, original); assert.equal(original.message, 'original-cancellation'); assert.equal(original.cleanupMessage, 'secondary-reset');
});

test('exact tuple proof rejects outside edits, insertions, removals and visibility changes even when root is unchanged', () => {
  const original = [row, pointer('20', 'STAGING')];
  assert.doesNotThrow(() => assertExactFrozenPointerTuples([...original].reverse(), original));
  for (const actual of [[row], [...original, pointer('30')], [row, { ...original[1], decisionReference: 'different' }], [row, { ...original[1], visibility: 'PUBLIC' }]]) {
    assert.throws(() => assertExactFrozenPointerTuples(actual, original), /REAL_GAME_POINTER_BASELINE_CHANGED/);
  }
});
test('read-only capture uses bounded keyset pages and preserves every external tuple', async () => {
  const actual = [pointer('', 'STAGING'), row, ...Array.from({ length: 1000 }, (_, i) => pointer(String(200 + i), 'STAGING'))].sort((a, b) => a.eaId < b.eaId ? -1 : a.eaId > b.eaId ? 1 : 0);
  const calls: string[] = []; let pages = 0;
  const db = { query: async (sql: string, args?: unknown[]) => {
    calls.push(sql);
    if (sql.includes('pg_control_system')) return { rows: [{ cluster: 'isolated', oid: '1' }] };
    if (sql.startsWith('WITH page')) { const offset = pages++ * 1000; assert.equal(args?.[0], offset ? actual[offset - 1].eaId : null); return { rows: actual.slice(offset, offset + 1000) }; }
    return { rows: [] };
  } } as unknown as PoolClient;
  const captured = await captureFrozenRootBaseline(db, request);
  assert.equal(pages, 2); assert.deepEqual(captured.frozenTuples, actual);
  assert(calls[0].includes('READ ONLY')); assert.equal(calls.at(-1), 'ROLLBACK');
  assert(!calls.some(sql => /^(INSERT|UPDATE|DELETE|CREATE)/.test(sql)));
});