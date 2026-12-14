// Invoked only by sessionConnectionRehearsal.mjs with its owned loopback cluster.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../app/generated/prisma/client'
import { readOnlyPgAdapter } from '../lib/readOnlyPgAdapter'
import net from 'node:net'

const config = JSON.parse(await readFile(process.argv[2], 'utf8'))
assert.equal(config.host, '127.0.0.1'); assert.match(config.database, /^pr75_fault_[a-f0-9]+$/)
assert.ok(config.port > 1024 && config.port < 65536)
const owner = new Pool({ ...config, user: 'fault_owner', max: 1 })
const sockets = new Set<net.Socket>()
let rejectNextConnection=false,accepted=0
const proxy = net.createServer(downstream => {
  accepted++
  if(rejectNextConnection){rejectNextConnection=false;downstream.resetAndDestroy();return}
  const upstream = net.connect(config.port, config.host)
  downstream.setNoDelay(true); upstream.setNoDelay(true)
  sockets.add(downstream)
  downstream.on('error', () => upstream.destroy()); upstream.on('error', () => downstream.destroy())
  downstream.on('close', () => { sockets.delete(downstream); upstream.destroy() })
  upstream.on('close', () => downstream.destroy())
  downstream.pipe(upstream); upstream.pipe(downstream)
})
await new Promise<void>(r => proxy.listen(0, '127.0.0.1', r))
const port = (proxy.address() as net.AddressInfo).port
const pool = new Pool({ ...config, port, user: 'fault_reader', max: 1, connectionTimeoutMillis: 5000 })
let connections = 0, idleErrors = 0
pool.on('connect', () => connections++); pool.on('error', () => idleErrors++)
const db = new PrismaClient({ adapter: readOnlyPgAdapter(new PrismaPg(pool)) })
const cases: { name: string; passed: boolean; code?: string; connections: number }[] = []
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const pid = async () => (await db.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0].pid
try {
  const identity = (await owner.query('SHOW data_directory')).rows[0].data_directory
  assert.equal(identity.replaceAll('\\','/'), config.directory.replaceAll('\\','/'))
  const flags = await db.$queryRaw<{ transaction_read_only: string }[]>`SHOW transaction_read_only`
  assert.equal(flags[0].transaction_read_only, 'on')
  await assert.rejects(db.$executeRawUnsafe('UPDATE "FaultMarker" SET n=9'), /(?:CONTROL|WRITE)_SQL_DENIED/)
  cases.push({ name: 'server read-only proof; write denied', passed: true, connections })

  const previous = await pid()
  assert.equal((await owner.query('SELECT pg_terminate_backend($1) AS killed', [previous])).rows[0].killed, true)
  for (let i=0;i<100 && pool.totalCount;i++) await pause(10)
  assert.equal(pool.totalCount, 0, 'idle dead connection evicted before new work')
  assert.ok(idleErrors >= 1)
  assert.notEqual(await pid(), previous)
  cases.push({ name: 'idle backend terminated; next independent request gets fresh socket', passed: true, connections })

  const idlePid=await pid()
  await owner.query('SELECT pg_terminate_backend($1)',[idlePid])
  for(let i=0;i<100&&pool.totalCount;i++)await pause(10)
  assert.equal(pool.totalCount,0)
  rejectNextConnection=true
  const attemptsBefore=accepted
  await assert.rejects(db.player.count(),error=>(error as {code?:string}).code==='P1017')
  assert.equal(accepted-attemptsBefore,1,'connection failure must not trigger automatic retry')
  assert.equal(await db.player.count(),0)
  cases.push({name:'TCP reset before BEGIN produces P1017; one attempt; next independent request succeeds',passed:true,code:'P1017',connections})

  let failedCode = ''
  await assert.rejects(db.$transaction(async tx => {
    const active = (await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`)[0].pid
    await owner.query('SELECT pg_terminate_backend($1)', [active]); await pause(25)
    await tx.$queryRaw`SELECT 177 AS never_retried`
  }), error => { failedCode = (error as { code?: string }).code ?? 'PG_NOT_QUERYABLE'; return failedCode === 'P1017' ||
    error instanceof Error && error.message === 'Client has encountered a connection error and is not queryable' })
  assert.equal(pool.totalCount, 0, 'failed active connection not returned as healthy')
  assert.ok(await pid())
  cases.push({ name: 'active backend terminated; original request fails once, next request recovers', passed: true, code: failedCode, connections })

  await assert.rejects(db.$transaction(async tx => {
    const pending = Promise.resolve(tx.$queryRaw`SELECT pg_sleep(1)`)
    const caught = pending.catch(error => { throw error })
    // Attach a rejection observer before injecting a real TCP RST.
    caught.catch(() => {})
    await pause(25)
    for (const socket of sockets) socket.resetAndDestroy()
    await caught
  }), error => (error as { code?: string; meta?: { driverAdapterError?: { cause?: { kind?: string } } } }).code === 'P2010' &&
    (error as { meta?: { driverAdapterError?: { cause?: { kind?: string } } } }).meta?.driverAdapterError?.cause?.kind === 'ConnectionClosed')
  assert.ok(await pid())
  cases.push({ name: 'raw SQL TCP reset maps to P2010/ConnectionClosed; next request recovers', passed: true, code: 'P2010', connections })

  const lock = await owner.connect()
  try {
    await lock.query('BEGIN'); await lock.query('LOCK TABLE "Player" IN ACCESS EXCLUSIVE MODE')
    const pending = Promise.resolve(db.player.count())
    pending.catch(() => {})
    for (let i=0;i<100;i++) {
      const waiting = await lock.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename='fault_reader' AND wait_event_type='Lock'")
      if (waiting.rows[0].n) break
      assert.ok(i<99, 'ORM read must be waiting in the server before reset')
      await pause(10)
    }
    for (const socket of sockets) socket.resetAndDestroy()
    await assert.rejects(pending, error => {
      failedCode = (error as { code?: string }).code ?? 'RAW_CONNECTION_TERMINATED'
      return failedCode === 'P1017' || error instanceof Error && error.message === 'Connection terminated unexpectedly'
    })
  } finally { await lock.query('ROLLBACK'); lock.release() }
  assert.equal(await db.player.count(), 0)
  cases.push({ name: 'ORM TCP reset fails once; driver error form recorded; next request recovers', passed: true, code:failedCode,connections })

  await assert.rejects(db.$transaction(async tx => {
    await tx.$queryRaw`SELECT 1`
    // Reproduce JS preventing the managed transaction from finishing in time.
    const until = performance.now()+150
    while (performance.now()<until) { /* Deliberate local CPU fault, no data writes. */ }
    await tx.$queryRaw`SELECT 288 AS expired_query`
  }, { timeout: 50 }), error => (error as { code?: string }).code === 'P2028')
  assert.ok(await pid())
  cases.push({ name: 'CPU expires managed transaction (P2028), subsequent request survives', passed: true, code: 'P2028', connections })

  const held=await pool.connect(),waitStart=performance.now(),beforeWait=accepted
  try{
    await assert.rejects(db.player.count(),error=>error instanceof Error&&/timeout exceeded when trying to connect/.test(error.message))
    const elapsed=performance.now()-waitStart
    assert.ok(elapsed>=4900&&elapsed<7000,'pool acquisition must fail within the configured five-second budget')
    assert.equal(accepted,beforeWait,'waiting for a leased pool slot must not spawn/retry sockets')
  }finally{held.release()}
  assert.equal(await db.player.count(),0)
  cases.push({name:'saturated one-slot pool fails before BEGIN within five seconds; next request recovers',passed:true,connections})

  for (let i=0;i<40;i++) {
    const rows = await db.$queryRaw<{ n: number }[]>`SELECT n FROM "FaultMarker"`
    assert.equal(rows[0].n, 1)
  }
  assert.equal(pool.waitingCount, 0); assert.equal(pool.totalCount, 1); assert.equal(pool.idleCount, 1)
  cases.push({ name: '40 sequential reads, no abandoned transactions or accumulating pool clients', passed: true, connections })
  await writeFile(process.argv[3], JSON.stringify({ status:'passed', synthetic:true, cases, pool:{ total:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount }, retries:0 },null,2))
  console.log('Connection fault cases passed:',cases.length)
} finally { await db.$disconnect(); await pool.end(); await owner.end(); for (const s of sockets) s.destroy(); await new Promise<void>(r=>proxy.close(()=>r())) }
