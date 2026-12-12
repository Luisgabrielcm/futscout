// Cooperative admission and durable local closure. This is not a database ACL.
import fs from 'node:fs'
import path from 'node:path'
import type { Prisma, PrismaClient } from '../app/generated/prisma/client'
import type { Client, QueryConfig } from 'pg'

export const ECONOMIC_FREEZE_LOCK = [17002026, 72002] as const
export const ECONOMIC_RELEASE_LOCK = [17002026, 72001] as const
// Relocate frozen Windows artifact paths without changing hashed manifests/journals.
// This maps files only; never database destinations or credentials.
export function readPrivateReleaseFile(file: string, originRoot = process.env.FUTSCOUT_RELEASE_ORIGIN_ROOT) {
  let selected = file
  if (originRoot && /^[A-Za-z]:[\\/]/.test(file)) {
    if (!path.win32.isAbsolute(originRoot)) throw Error('ECONOMIC_ORIGIN_ROOT_INVALID')
    const relative = path.win32.relative(originRoot, file)
    const parts = relative.split(/[\\/]/)
    if (path.win32.isAbsolute(relative) || parts.includes('..') || parts[0] !== 'audit' || parts[1] !== 'output')
      throw Error('ECONOMIC_PRIVATE_PATH_REQUIRED')
    selected = path.resolve(...parts)
  }
  const root = fs.realpathSync('audit/output'), actual = fs.realpathSync(selected), relative = path.relative(root, actual)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw Error('ECONOMIC_PRIVATE_PATH_REQUIRED')
  return fs.readFileSync(actual)
}
// Never persist arbitrary driver messages, stacks, URLs or addresses.
export function keeperErrorEvidence(error: unknown) {
  const e = error as { code?: unknown; message?: unknown; syscall?: unknown; cause?: { code?: unknown } }
  const token = (value: unknown) => typeof value === 'string' && /^[A-Z0-9_]{2,64}$/.test(value) ? value : undefined
  const message = typeof e?.message === 'string' ? e.message : ''
  const knownMessage = ['Connection terminated unexpectedly', 'Connection terminated', 'Query read timeout',
    'Connection terminated due to connection timeout'].includes(message) ? message : undefined
  return { code: token(e?.code), causeCode: token(e?.cause?.code), knownMessage,
    controlError: /^(ECONOMIC|RELEASE)_[A-Z_]+$/.test(message) ? message : undefined,
    syscall: typeof e?.syscall === 'string' && /^[a-z_]{1,32}$/.test(e.syscall) ? e.syscall : undefined,
    timeout: /timeout/i.test(message) }
}
export function assertMaintenanceHeartbeat(previous: number, now = Date.now()) {
  if (now < previous || now - previous > 15000) throw Error('ECONOMIC_KEEPER_HEARTBEAT_EXPIRED')
}
export const economicAdmissionSql = 'SELECT pg_try_advisory_xact_lock_shared(17002026,72002) AS admitted'
export const economicStageAdmissionSql = 'SELECT pg_try_advisory_xact_lock_shared(17002026,72003) AS admitted'
export type EconomicMaintenanceState = {
  version: 'economic-maintenance-v1'; status: 'DRAINING' | 'FROZEN' | 'RESUME_REQUESTED' | 'OPEN';
  resourceRef: string; targetHash: string; nonce: string; databaseOid: string;
  pid: number; backendStart: string; applicationName: string; createdAt: string;
  heartbeatFile?: string; keeperOsPid?: number;
  heartbeatFormat?: 'NDJSON_V1';
}
export const maintenanceFile = () => path.resolve(process.env.FUTSCOUT_ECONOMIC_MAINTENANCE_FILE ??
  'audit/output/economic-writer-maintenance.private.json')
export function readMaintenance(file = maintenanceFile()): EconomicMaintenanceState | undefined {
  if (!fs.existsSync(file)) return undefined
  if (fs.lstatSync(file).isSymbolicLink()) throw Error('ECONOMIC_MAINTENANCE_INVALID')
  const state = JSON.parse(fs.readFileSync(file, 'utf8')) as EconomicMaintenanceState
  if (state.version !== 'economic-maintenance-v1' || !['DRAINING', 'FROZEN', 'RESUME_REQUESTED', 'OPEN'].includes(state.status) ||
      !/^[a-f0-9]{64}$/.test(state.targetHash) || !/^[a-f0-9]{32}$/.test(state.nonce) || !state.resourceRef)
    throw Error('ECONOMIC_MAINTENANCE_INVALID')
  return state
}
export function saveMaintenance(file: string, state: EconomicMaintenanceState, exclusive = false) {
  const temporary = exclusive ? file : `${file}.${state.nonce}.tmp`
  const fd = fs.openSync(temporary, 'wx', 0o600)
  try { fs.writeFileSync(fd, JSON.stringify(state, null, 2) + '\n'); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
  if (!exclusive) fs.renameSync(temporary, file)
}
const permits = new WeakMap<object, () => Promise<void>>()
// Only the scoped, stage-only operational client may be registered by its caller.
export function authorizeMaintenanceStage(client: object, verifyLease: () => Promise<void>) { permits.set(client, verifyLease) }
// Recheck inside the transaction immediately before returning to Prisma's commit.
export async function verifyEconomicWriteLease(client: object) { await permits.get(client)?.() }
export function appendKeeperRecord(file: string, entry: object) {
  const line = JSON.stringify(entry) + '\n'
  if (Buffer.byteLength(line) > 4096) throw Error('ECONOMIC_HEARTBEAT_RECORD_SIZE')
  const fd = fs.openSync(file, 'a', 0o600)
  try { fs.writeFileSync(fd, line); fs.fsyncSync(fd) } finally { fs.closeSync(fd) }
}
export function readKeeperRecord(file: string) {
  const fd = fs.openSync(file, 'r')
  try {
    const size = fs.fstatSync(fd).size, offset = Math.max(0, size - 8192)
    const bytes = Buffer.alloc(size - offset)
    const n = fs.readSync(fd, bytes, 0, bytes.length, offset)
    const text = bytes.subarray(0,n).toString('utf8'), end = text.lastIndexOf('\n')
    const start = text.lastIndexOf('\n', end - 1) + 1
    if (end < 0 || offset > 0 && start === 0) throw Error('ECONOMIC_HEARTBEAT_INCOMPLETE')
    // Ignore an in-progress trailing append, never a malformed completed record.
    return JSON.parse(text.slice(start,end))
  } finally { fs.closeSync(fd) }
}
export function startLeaseWatchdog(verify: () => Promise<void>, onLoss: () => void, intervalMs = 1000) {
  let running: Promise<void> | undefined, stopped = false
  const timer = setInterval(() => {
    if (stopped || running) return
    running = verify().catch(() => { stopped = true; clearInterval(timer); onLoss() })
      .finally(() => { running = undefined })
  }, intervalMs)
  return async () => { stopped = true; clearInterval(timer); await running }
}
export function verifyKeeperHeartbeat(state: EconomicMaintenanceState) {
  if (!state.heartbeatFile) return // historical markers still require the real SQL lock
  const root = fs.realpathSync('audit/output'), file = fs.realpathSync(state.heartbeatFile)
  const relative = path.relative(root, file)
  if (relative.startsWith('..') || path.isAbsolute(relative) || fs.lstatSync(state.heartbeatFile).isSymbolicLink())
    throw Error('ECONOMIC_HEARTBEAT_PATH')
  const health = state.heartbeatFormat === 'NDJSON_V1' ? readKeeperRecord(file) : JSON.parse(fs.readFileSync(file, 'utf8'))
  if (health.nonce !== state.nonce || health.keeperOsPid !== state.keeperOsPid || health.status !== 'HEALTHY' ||
      !Number.isFinite(Date.parse(health.checkedAt))) throw Error('ECONOMIC_KEEPER_UNHEALTHY')
  assertMaintenanceHeartbeat(Date.parse(health.checkedAt))
}
export async function verifyKeeperSession(db: Pick<Client, 'query'>, state: EconomicMaintenanceState) {
  const query: QueryConfig & { query_timeout: number } = { text: `SELECT pg_backend_pid() AS pid,backend_start::text AS started
    FROM pg_stat_activity WHERE pid=pg_backend_pid()`, query_timeout: 5000 }
  const result = await db.query(query)
  if (result.rows[0]?.pid !== state.pid || result.rows[0]?.started !== state.backendStart)
    throw Error('ECONOMIC_KEEPER_SESSION_CHANGED')
}
export async function verifyEconomicFreeze(connection: Pick<Client, 'query'>, state: EconomicMaintenanceState | undefined,
  targetHash: string) {
  if (!state || state.status !== 'FROZEN' || state.targetHash !== targetHash) throw Error('ECONOMIC_FREEZE_NOT_PROVED')
  verifyKeeperHeartbeat(state)
  const result = await connection.query(`SELECT 1 FROM pg_locks l JOIN pg_stat_activity a ON a.pid=l.pid
    WHERE l.locktype='advisory' AND l.classid=17002026 AND l.objid=72002 AND l.objsubid=2
    AND l.granted AND l.mode='ExclusiveLock' AND l.database=$1::oid AND a.pid=$2
    AND a.backend_start=$3::timestamptz AND a.application_name=$4
    AND l.database=(SELECT oid FROM pg_database WHERE datname=current_database())`,
  [state.databaseOid, state.pid, state.backendStart, state.applicationName])
  if (result.rowCount !== 1) throw Error('ECONOMIC_FREEZE_LEASE_LOST')
}
export async function proveDrainedPendingAbsence(connection: Pick<Client, 'query'>, state: EconomicMaintenanceState | undefined, targetHash: string) {
  await verifyEconomicFreeze(connection, state, targetHash)
  const owned = (await connection.query(`SELECT count(*)::int AS n FROM pg_locks WHERE pid=pg_backend_pid()
    AND locktype='advisory' AND classid=17002026 AND objid IN (72001,72003) AND objsubid=2
    AND granted AND mode='ExclusiveLock'`)).rows[0].n
  if (owned !== 2) throw Error('ECONOMIC_RECONCILIATION_DRAIN_NOT_PROVED')
  return { targetHash, maintenanceNonce: state!.nonce, checkedAt: new Date().toISOString() }
}
export async function admitEconomicWrite(client: Pick<PrismaClient, '$transaction'>, tx: Prisma.TransactionClient) {
  const permit = permits.get(client)
  if (permit) {
    await permit()
    const active = await tx.$queryRaw<{ admitted: boolean }[]>`SELECT pg_try_advisory_xact_lock_shared(17002026,72003) AS admitted`
    if (active.length !== 1 || active[0].admitted !== true) throw Error('ECONOMIC_STAGE_DRAIN_ACTIVE')
    await permit()
    return
  }
  const assertOpen = () => { const state = readMaintenance(); if (state && state.status !== 'OPEN') throw Error('ECONOMIC_WRITERS_FROZEN') }
  assertOpen()
  const rows = await tx.$queryRaw<{ admitted: boolean }[]>`SELECT pg_try_advisory_xact_lock_shared(17002026,72002) AS admitted`
  if (rows.length !== 1 || rows[0].admitted !== true) throw Error('ECONOMIC_WRITERS_FROZEN')
  assertOpen() // closes the race with an activation between file check and lock
}
