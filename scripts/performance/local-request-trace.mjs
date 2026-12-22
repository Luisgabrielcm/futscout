import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import { AsyncLocalStorage } from 'node:async_hooks'
import { monitorEventLoopDelay, performance, PerformanceObserver } from 'node:perf_hooks'
import pg from 'pg'
import tracer from 'next/dist/server/lib/trace/tracer.js'

// Opt-in preload for the isolated capacity harness. Never import from Next runtime.
assert.equal(process.env.FUTSCOUT_PERF_LOCAL, '1')
const db = new URL(process.env.DATABASE_URL ?? '')
assert.equal(db.hostname, '127.0.0.1')
assert.equal(db.port, '55438')
assert.equal(db.pathname, '/perf_catalog_utf8')
const log = fs.createWriteStream(process.env.FUTSCOUT_PERF_TRACE_FILE, { flags: 'wx' })
const clock = () => performance.timeOrigin + performance.now()
const duration = (end, start) => Math.round((end - start) * 100) / 100
const context = new AsyncLocalStorage()
function write(record) { log.write(`${JSON.stringify(record)}\n`) }

function recordSpan(request, kind, start) {
  if (!request.finished) request[kind].push([start, clock()])
}

const emit = http.Server.prototype.emit
http.Server.prototype.emit = function (event, ...args) {
  const [req, res] = args
  if (event !== 'request' || !['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
    return emit.call(this, event, ...args)
  }
  const key = req.headers['x-futscout-perf-request']
  const sent = Number(req.headers['x-futscout-perf-sent'])
  if (typeof key !== 'string' || !/^[a-z0-9-]{1,80}$/.test(key) || !Number.isFinite(sent)) {
    return emit.call(this, event, ...args)
  }
  const start = clock()
  const request = { start, pool: [], held: [], sql: [], react: [], finished: false }
  let first
  const writeHead = res.writeHead
  res.writeHead = function (...head) { first ??= clock(); return writeHead.apply(this, head) }
  const finish = () => {
    if (request.finished) return
    request.finished = true
    const end = clock()
    // Durations may overlap. Keep intervals for exclusive wall-time attribution offline.
    const intervals = kind => request[kind].map(([from, to]) => [duration(from, start), duration(to, start)])
    write({ kind: 'request', key, pid: process.pid, status: res.statusCode, complete: res.writableFinished,
      ingressMs: duration(start, sent), firstWriteMs: first === undefined ? null : duration(first, start),
      nodeWallMs: duration(end, start), nodeFlushMs: first === undefined ? null : duration(end, first),
      pool: intervals('pool'), held: intervals('held'), sql: intervals('sql'), react: intervals('react') })
  }
  res.once('finish', finish)
  res.once('close', finish)
  return context.run(request, () => emit.call(this, event, ...args))
}

function watchRelease(request, client) {
  const release = client.release
  const acquired = clock()
  client.release = function (...args) {
    recordSpan(request, 'held', acquired)
    return release.apply(this, args)
  }
  return client
}

const connect = pg.Pool.prototype.connect
pg.Pool.prototype.connect = function (callback) {
  const request = context.getStore()
  if (!request) return connect.apply(this, arguments)
  assert.equal(String(this.options.port ?? new URL(this.options.connectionString).port), '55438')
  const start = clock()
  if (typeof callback === 'function') {
    return connect.call(this, (error, client, release) => {
      recordSpan(request, 'pool', start)
      if (!error && client) watchRelease(request, client)
      context.run(request, () => callback(error, client, client?.release ?? release))
    })
  }
  return connect.call(this).then(client => {
    recordSpan(request, 'pool', start)
    return watchRelease(request, client)
  }, error => {
    recordSpan(request, 'pool', start)
    throw error
  })
}

const query = pg.Client.prototype.query
pg.Client.prototype.query = function (...args) {
  const request = context.getStore()
  if (!request) return query.apply(this, args)
  assert.equal(this.host, '127.0.0.1')
  assert.equal(String(this.port), '55438')
  assert.equal(this.database, 'perf_catalog_utf8')
  const start = clock()
  const last = args.length - 1
  if (typeof args[last] === 'function') {
    const callback = args[last]
    args[last] = function (...result) {
      recordSpan(request, 'sql', start)
      return callback.apply(this, result)
    }
    return query.apply(this, args)
  }
  const result = query.apply(this, args)
  return result?.finally ? result.finally(() => recordSpan(request, 'sql', start)) : result
}

const nextTracer = tracer.getTracer()
const trace = nextTracer.trace
const reactSpans = new Set(['AppRender.renderToNodeFizzStream', 'AppRender.renderToReadableStream', 'AppRender.renderToString'])
nextTracer.trace = function (name, ...args) {
  const request = context.getStore()
  if (!request || !reactSpans.has(name)) return trace.call(this, name, ...args)
  const start = clock()
  const result = trace.call(this, name, ...args)
  if (!result?.then) { recordSpan(request, 'react', start); return result }
  return result.then(value => {
    const ready = value?.allReady ?? value?.stream?.allReady
    if (ready?.then) void ready.then(() => recordSpan(request, 'react', start), () => recordSpan(request, 'react', start))
    else recordSpan(request, 'react', start)
    return value
  }, error => { recordSpan(request, 'react', start); throw error })
}

const delay = monitorEventLoopDelay({ resolution: 10 })
delay.enable()
let cpu = process.cpuUsage(), elu = performance.eventLoopUtilization(), last = clock(), gcMs = 0, gcCount = 0
const collector = new PerformanceObserver(list => {
  for (const entry of list.getEntries()) { gcMs += entry.duration; gcCount++ }
})
collector.observe({ entryTypes: ['gc'] })
setInterval(() => {
  const now = clock(), diff = process.cpuUsage(cpu), loop = performance.eventLoopUtilization(elu)
  const memory = process.memoryUsage()
  write({ kind: 'process', pid: process.pid, from: last, to: now,
    cpuMs: (diff.user + diff.system) / 1000, eventLoop: loop.utilization, loopP95Ms: delay.percentile(95) / 1e6,
    rssMiB: memory.rss / 2 ** 20, heapMiB: memory.heapUsed / 2 ** 20, gcMs, gcCount })
  cpu = process.cpuUsage(); elu = performance.eventLoopUtilization(); last = now
  gcMs = 0; gcCount = 0; delay.reset()
}, 1000).unref()
