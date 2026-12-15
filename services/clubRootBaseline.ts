import { randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import type { PoolClient } from 'pg';
import { jointHash, verifyJointReadIndex, type JointReadIndexEntry } from '../lib/jointTransferContexts';
import { realGamePolicyHash } from '../lib/realGameProjection';

const sources = ['Player', 'EaRosterReference', 'PlayerClubContextRevision', 'PlayerClubContextSelection'];
const columns = ['eaId', 'selectionVersion', 'revisionId', 'decisionReference', 'payloadHash', 'snapshotId', 'snapshotHash', 'revisionEaId', 'rosterId', 'playerId', 'visibility'] as const;
export type Pointer = JointReadIndexEntry & { revisionEaId: string; rosterId: string; playerId: string; visibility: string };
export type RootScopeApproval = { scopeEaIds: string[]; expectedRoot: string; databaseClusterId: string; databaseOid: string };
export type RootBaselineRequest = RootScopeApproval & { frozenTuples: Pointer[] };
export type FrozenRootGuard = Readonly<{ root: string; allTuplesHash: string; totalTuples: number; externalTuples: number; timings: Readonly<Record<string, number>> }>;
type Lease = { db: PoolClient; table: string; tableOid: string; backend: number; context: string };
const leases = new WeakMap<FrozenRootGuard, Lease>();
/** Includes every selection, including hidden/unconfigured players. No payload JSON or timestamp conversion. */
export const allPointerMetadataSql = `SELECT s."eaPlayerId" AS "eaId",s.version AS "selectionVersion",s."revisionId",s."decisionReference",r."contentHash" AS "payloadHash",r."rosterReferenceId" AS "snapshotId",e."contentHash" AS "snapshotHash",r."eaPlayerId" AS "revisionEaId",e.id AS "rosterId",p.id AS "playerId",p."eaImportVisibility"::text AS visibility FROM "PlayerClubContextSelection" s LEFT JOIN "PlayerClubContextRevision" r ON r.id=s."revisionId" LEFT JOIN "EaRosterReference" e ON e.id=r."rosterReferenceId" LEFT JOIN "Player" p ON p."externalId"=s."eaPlayerId"`;

export function authenticateFrozenPointers(rows: Pointer[], request: RootScopeApproval) {
  if (!Array.isArray(request.scopeEaIds) || !request.scopeEaIds.length || new Set(request.scopeEaIds).size !== request.scopeEaIds.length || !/^[a-f0-9]{64}$/.test(request.expectedRoot)) throw Error('REAL_ROOT_BASELINE_CONFIGURATION_INVALID');
  const map = new Map<string, Pointer>();
  for (const row of rows) {
    if (map.has(row.eaId) || row.eaId !== row.revisionEaId || row.snapshotId !== row.rosterId || !row.playerId || !row.visibility || !Number.isSafeInteger(row.selectionVersion) || row.selectionVersion < 1 || !row.revisionId || !row.decisionReference || !/^[a-f0-9]{64}$/.test(row.payloadHash) || !/^[a-f0-9]{64}$/.test(row.snapshotHash)) throw Error('REAL_ROOT_BASELINE_TUPLE_INVALID');
    map.set(row.eaId, row);
  }
  const entries = request.scopeEaIds.map(eaId => {
    const row = map.get(eaId);
    if (!row || row.visibility !== 'PUBLIC') throw Error('REAL_ROOT_BASELINE_SCOPE_CHANGED');
    return { eaId, selectionVersion: row.selectionVersion, revisionId: row.revisionId, decisionReference: row.decisionReference, payloadHash: row.payloadHash, snapshotId: row.snapshotId, snapshotHash: row.snapshotHash };
  });
  const index = { version: 2 as const, policyHash: realGamePolicyHash, entries };
  verifyJointReadIndex(index, request.scopeEaIds, request.expectedRoot);
  // This seal covers outside-index tuples too; equality inside the writer does not rely on this hash alone.
  return { root: request.expectedRoot, allTuplesHash: jointHash(rows), totalTuples: rows.length, externalTuples: rows.length - entries.length };
}

/** Preserve the primary error. A client-side timeout does not establish that the server query finished. */
export async function rollbackPreservingPrimary(db: PoolClient, primary: unknown) {
  const client = db as unknown as { _queryable?: boolean; connection?: { stream?: { destroyed?: boolean; destroy(): void } } };
  const error = primary as { message?: string; code?: string; cleanupMessage?: string };
  const stream = client.connection?.stream;
  if (stream?.destroyed) return;
  if (error?.message === 'Query read timeout' || /^(ECONNRESET|ECONNABORTED|EPIPE|ETIMEDOUT|ETIMEOUT|08000|08003|08006)$/.test(error?.code ?? '') || client._queryable === false) { stream?.destroy(); return; }
  try { await db.query('ROLLBACK'); }
  catch (cleanup) { stream?.destroy(); if (error && typeof error === 'object' && Object.isExtensible(error)) error.cleanupMessage = cleanup instanceof Error ? cleanup.message : 'ROLLBACK_FAILED'; }
}
/** Exact equality is independent of the seal hash and includes inserted/deleted/out-of-scope rows. */
export function assertExactFrozenPointerTuples(actual: Pointer[], frozen: Pointer[]) {
  const expected = new Map<string, Pointer>();
  for (const row of frozen) { if (expected.has(row.eaId)) throw Error('REAL_ROOT_BASELINE_TUPLE_INVALID'); expected.set(row.eaId, row); }
  for (const row of actual) {
    const before = expected.get(row.eaId);
    if (!before || columns.some(column => row[column] !== before[column])) throw Object.assign(Error('REAL_GAME_POINTER_BASELINE_CHANGED'), { conflictEaId: row.eaId });
    expected.delete(row.eaId);
  }
  if (expected.size) throw Object.assign(Error('REAL_GAME_POINTER_BASELINE_CHANGED'), { conflictEaId: expected.keys().next().value });
}

/** Explicit read-only capture; persist once with an exclusive file create. Never silently recapture on resume. */
export async function captureFrozenRootBaseline(db: PoolClient, approval: RootScopeApproval): Promise<RootBaselineRequest> {
  approval = structuredClone(approval);
  const start = performance.now(), rows: Pointer[] = [];
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await db.query("SET LOCAL statement_timeout='15s'");
    const physical = (await db.query('SELECT (pg_control_system()).system_identifier::text cluster,(SELECT oid::text FROM pg_database WHERE datname=current_database()) oid')).rows[0];
    if (physical.cluster !== approval.databaseClusterId || physical.oid !== approval.databaseOid) throw Error('REAL_ROOT_BASELINE_DATABASE_CHANGED');
    let cursor: string | null = null;
    for (;;) {
      const page = (await db.query(`WITH page AS MATERIALIZED (SELECT * FROM "PlayerClubContextSelection" WHERE ($1::text IS NULL OR "eaPlayerId">$1) ORDER BY "eaPlayerId" LIMIT 1000) ${allPointerMetadataSql.replace('FROM "PlayerClubContextSelection" s', 'FROM page s')} ORDER BY s."eaPlayerId"`, [cursor])).rows as Pointer[];
      rows.push(...page);
      if (performance.now() - start > 15000 || rows.length > 200000) throw Error('REAL_ROOT_BASELINE_CAPTURE_BUDGET_EXCEEDED');
      if (page.length < 1000) break;
      cursor = page[page.length - 1].eaId;
    }
    await db.query('ROLLBACK');
  } catch (error) { await rollbackPreservingPrimary(db, error); throw error; }
  authenticateFrozenPointers(rows, approval); // CPU work after the read transaction ends.
  return { ...approval, frozenTuples: rows };
}

async function sourceContext(db: PoolClient) {
  const rows = (await db.query('SELECT name,to_regclass(quote_ident(name))::oid::text AS oid FROM unnest($1::text[]) AS name ORDER BY name', [sources])).rows;
  if (rows.length !== sources.length || rows.some(row => !row.oid)) throw Error('REAL_ROOT_BASELINE_SCHEMA_MISSING');
  return jointHash(rows);
}

/** Session-local preparation only: source tables are SELECTed; pg_temp data is discarded when the connection closes.
 * No root/hash work occurs inside the later snapshot publication transaction. Use a dedicated direct connection. */
export async function prepareFrozenRootGuard(db: PoolClient, request: RootBaselineRequest): Promise<FrozenRootGuard> {
  if (!Array.isArray(request.frozenTuples)) throw Error('REAL_ROOT_BASELINE_FROZEN_TUPLES_REQUIRED');
  request = structuredClone(request);
  const table = 'club_root_' + randomBytes(12).toString('hex'), relation = 'pg_temp."' + table + '"';
  const timings: Record<string, number> = {}; let rows: Pointer[]; let backend: number; let tableOid: string; let context: string;
  const cpu = performance.now(), authenticated = authenticateFrozenPointers(request.frozenTuples, request);
  timings.authenticationOutsideWriteTransactionMs = performance.now() - cpu;
  const start = performance.now();
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
  try {
    await db.query("SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='3s'");
    const physical = (await db.query('SELECT (pg_control_system()).system_identifier::text cluster,(SELECT oid::text FROM pg_database WHERE datname=current_database()) oid,pg_backend_pid() backend')).rows[0];
    if (physical.cluster !== request.databaseClusterId || physical.oid !== request.databaseOid) throw Error('REAL_ROOT_BASELINE_DATABASE_CHANGED');
    backend = physical.backend;
    const freeze = performance.now();
    await db.query(`CREATE TEMP TABLE "${table}" ON COMMIT PRESERVE ROWS AS ${allPointerMetadataSql}`);
    await db.query(`ALTER TABLE ${relation} ADD PRIMARY KEY ("eaId")`);
    timings.serverFreezeMs = performance.now() - freeze;
    await db.query(`ANALYZE ${relation}`);
    context = await sourceContext(db);
    tableOid = (await db.query('SELECT to_regclass($1)::oid::text oid', [relation])).rows[0].oid;
    // Prevent accidental changes to the frozen relation; its OID/backend are checked again under locks.
    await db.query(`CREATE FUNCTION pg_temp."${table}_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'REAL_ROOT_BASELINE_IMMUTABLE'; END $$`);
    await db.query(`CREATE TRIGGER immutable_rows BEFORE INSERT OR UPDATE OR DELETE ON ${relation} FOR EACH ROW EXECUTE FUNCTION pg_temp."${table}_immutable"()`);
    await db.query(`CREATE TRIGGER immutable_truncate BEFORE TRUNCATE ON ${relation} FOR EACH STATEMENT EXECUTE FUNCTION pg_temp."${table}_immutable"()`);
    const transfer = performance.now();
    rows = (await db.query(`SELECT * FROM ${relation} ORDER BY "eaId" COLLATE "C"`)).rows as Pointer[];
    timings.frozenRowsReadMs = performance.now() - transfer;
    await db.query('COMMIT');
  } catch (error) { await rollbackPreservingPrimary(db, error); throw error; }
  timings.preparationTransactionMs = performance.now() - start;
  const compare = performance.now(); assertExactFrozenPointerTuples(rows!, request.frozenTuples);
  timings.exactFrozenTupleComparisonMs = performance.now() - compare;
  const guard = Object.freeze({ ...authenticated, timings: Object.freeze(timings) });
  leases.set(guard, { db, table: relation, tableOid: tableOid!, backend: backend!, context: context! });
  return guard;
}

/** Call after BEGIN and before any snapshot/current INSERT. Locks prevent phantoms and changes in joined metadata. */
export async function assertFrozenRootGuard(db: PoolClient, guard: FrozenRootGuard) {
  const lease = leases.get(guard);
  if (!lease || lease.db !== db) throw Error('REAL_ROOT_BASELINE_SESSION_CHANGED');
  const start = performance.now();
  await db.query("SET LOCAL lock_timeout='3s'");
  await db.query('LOCK TABLE "Player","EaRosterReference","PlayerClubContextRevision","PlayerClubContextSelection" IN SHARE MODE');
  const session = (await db.query('SELECT pg_backend_pid() backend,to_regclass($1)::oid::text oid', [lease.table])).rows[0];
  if (session.backend !== lease.backend || session.oid !== lease.tableOid || await sourceContext(db) !== lease.context) throw Error('REAL_ROOT_BASELINE_SESSION_CHANGED');
  const actualTuple = columns.map(c => `a."${c}"${c === 'selectionVersion' ? '' : ' COLLATE "C"'}`).join(','), frozenTuple = columns.map(c => `f."${c}"${c === 'selectionVersion' ? '' : ' COLLATE "C"'}`).join(',');
  const witness = (await db.query(`WITH actual AS MATERIALIZED (${allPointerMetadataSql}) SELECT COALESCE(a."eaId",f."eaId") AS "eaId" FROM actual a FULL OUTER JOIN ${lease.table} f ON a."eaId" COLLATE "C"=f."eaId" COLLATE "C" WHERE a."eaId" IS NULL OR f."eaId" IS NULL OR ROW(${actualTuple}) IS DISTINCT FROM ROW(${frozenTuple}) LIMIT 1`)).rows[0];
  if (witness) throw Object.assign(Error('REAL_GAME_POINTER_BASELINE_CHANGED'), { conflictEaId: witness.eaId });
  return { root: guard.root, allTuplesHash: guard.allTuplesHash, totalTuples: guard.totalTuples, compareMs: performance.now() - start };
}

export async function requirePublicationRootGuard(db: PoolClient, guard?: FrozenRootGuard) {
  if (!guard) throw Error('REAL_ROOT_BASELINE_REQUIRED');
  return assertFrozenRootGuard(db, guard);
}