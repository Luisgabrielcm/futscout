import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'

const [labArg, artifactArg, candidateDist = '.next-latency-candidate', round = 'abba', baseArg, baseDist = '.next-indexed-final'] = process.argv.slice(2)
assert(labArg && artifactArg && /^\.next-[a-z0-9-]+$/.test(candidateDist) && /^\.next-[a-z0-9-]+$/.test(baseDist) && ['ab','ba','abba'].includes(round),
  'Expected lab directory, new report directory, optional build directory and optional round (ab, ba or abba)')
const lab = path.resolve(labArg), baseLab = path.resolve(baseArg ?? labArg), output = path.resolve(artifactArg)
fs.mkdirSync(output)
const preload = new URL('./local-request-trace.mjs', import.meta.url).href
const next = createRequire(import.meta.url).resolve('next/dist/bin/next')
const dsn = 'postgresql://perf@127.0.0.1:55438/perf_catalog_utf8'
const ports = [3138, 3139]
const time = () => performance.timeOrigin + performance.now()
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const p95 = values => values.length ? [...values].sort((a,b) => a-b)[Math.ceil(.95 * values.length)-1] : null
const median = values => values.length ? [...values].sort((a,b) => a-b)[Math.ceil(.50 * values.length)-1] : null
const db = new pg.Client({ connectionString: dsn, connectionTimeoutMillis: 4000 })
await db.connect()
const { rows: [guard] } = await db.query(`SELECT current_database() db, inet_server_port() port,
  inet_server_addr()::text AS host, current_setting('log_statement') logs`)
assert.deepEqual(guard, { db:'perf_catalog_utf8', port:55438, host:'127.0.0.1/32', logs:'none' })

const { rows: [team] } = await db.query(`SELECT c.slug,l.slug league FROM "Club" c JOIN "Player" p ON p."clubId"=c.id
  JOIN "League" l ON l.id=c."leagueId" GROUP BY c.id,l.id ORDER BY (c.name ILIKE '%Paris%') DESC,count(*) DESC,c.id LIMIT 1`)
const { rows: picks } = await db.query(`SELECT slug,name FROM "Player" WHERE "eaImportVisibility"='PUBLIC'
  ORDER BY (name ILIKE '%Hakimi%' OR name ILIKE '%Koundé%') DESC,"officialOverall" DESC,id LIMIT 14`)
const [first, second] = picks
const pair = encodeURIComponent(`${first.slug},${second.slug}`)
const cases = [
  ['home','/pt',/playersGrid/], ['search','/en/jogadores?membershipContext=GAME&position=GOL',/playerSearchForm/],
  ['search','/pt/jogadores?membershipContext=GAME&position=MC&sort=potential-desc&page=2',/playerSearchForm/],
  ['economics','/en/jogadores?membershipContext=REAL&sort=value-desc&page=3',/playerSearchForm/],
  ['economics','/pt/jogadores?membershipContext=GAME&sort=value-asc',/playerSearchForm/],
  ['clubs','/pt/clubes?membershipContext=GAME',/Clubes/], ['clubs','/en/clubes?membershipContext=REAL&search=Paris',/directoryFilters/],
  ['roster',`/pt/clubes/${team.slug}?membershipContext=GAME&tab=squad`,/clubSquadList|clubProfile/],
  ['leagues','/en/ligas?membershipContext=GAME',/Leagues/], ['countries','/pt/selecoes?membershipContext=GAME',/Países|Seleções/],
  ['comparison',`/en/comparar?context=REAL&players=${pair}`,/realComparisonStatistics/],
  ['favorites',`/pt/favoritos?context=GAME&players=${first.slug}`,/Favoritos/],
  ['profile',`/pt/jogadores/${first.slug}`,/OVR EA|Dados do jogador/],
  ['profile',`/en/jogadores/${second.slug}/vida-real`,/OVR EA|Real life|Real-world/],
  ...picks.map((row, i) => ['search',`/${i%2?'en':'pt'}/jogadores?membershipContext=${i%3?'GAME':'REAL'}&search=${encodeURIComponent(row.name)}`,/playerSearchForm/]),
]

const tabChecks = ['pt','en'].flatMap(locale => [
  ['history',`/${locale}/historico`,/<h1>(Histórico|History)<\/h1>/],
  ['league-detail',`/${locale}/ligas/${team.league}?membershipContext=GAME`,/id="clubs-title"/],
  ['national-team',`/${locale}/selecoes/fr?membershipContext=GAME`,/France|França/],
  ['home',`/${locale}`,/playersGrid/],
  ['clubs',`/${locale}/clubes?membershipContext=REAL`,/directoryFilters/],
  ['profile-real',`/${locale}/jogadores/${second.slug}/vida-real`,/data-domain="real"/],
])

function request(agent, port, [group, target, marker], key) {
  return new Promise(resolve => {
    const started = time()
    let socketAt, sentAt, firstAt, bytes = 0, settled = false
    const finish = data => { if (!settled) { settled = true; clearTimeout(deadline); resolve({ key, group, totalMs:time()-started, ...data }) } }
    const req = http.get({ hostname:'127.0.0.1', port, path:target, agent,
      headers:{'x-futscout-perf-request':key,'x-futscout-perf-sent':String(started),'Accept-Encoding':'identity'} }, res => {
      firstAt = time()
      const body = []
      res.on('data', chunk => { bytes += chunk.length; if (bytes <= 2_000_000) body.push(chunk) })
      res.once('aborted', () => finish({ ok:false, error:'ABORTED' }))
      res.once('end', () => {
        const html = Buffer.concat(body).toString()
        finish({ status:res.statusCode, bytes,
        ok:res.statusCode===200 && marker.test(html) && !/data-dgst="(?:\d+|NEXT_HTTP_ERROR_FALLBACK)/.test(html),
        socketQueueMs:(socketAt??started)-started, sendMs:(sentAt??started)-(socketAt??started), ttfbMs:firstAt-started, receiveMs:time()-firstAt })
      })
    })
    const deadline = setTimeout(() => req.destroy(Error('DEADLINE')), 30000)
    req.once('socket', () => { socketAt = time() })
    req.once('finish', () => { sentAt = time() })
    req.once('error', error => finish({ ok:false, error:error.code??error.message }))
  })
}

async function snapshotDb() {
  const { rows:[row] } = await db.query(`SELECT (SELECT temp_bytes FROM pg_stat_database WHERE datname=current_database()) AS temp,
    (SELECT deadlocks FROM pg_stat_database WHERE datname=current_database()) AS deadlocks,
    COALESCE(sum(calls),0) AS calls,COALESCE(sum(total_exec_time),0) AS exec,
    COALESCE(sum(total_plan_time),0) AS plan,COALESCE(sum(temp_blks_written),0) AS temp_blocks
    FROM pg_stat_statements WHERE dbid=(SELECT oid FROM pg_database WHERE datname=current_database())
      AND query NOT LIKE '%pg_stat_statements%' AND query NOT LIKE '%pg_stat_activity%'`)
  return row
}

function rangeUnion(intervals) {
  const bounds = [...intervals].filter(([start,end]) => end>=start).sort((a,b) => a[0]-b[0])
  let end = -Infinity, total = 0
  for (const [from,to] of bounds) {
    total += Math.max(0, to-Math.max(end,from))
    end = Math.max(end,to)
  }
  return total
}

function readEvents(prefix) {
  return ports.flatMap(port => fs.readFileSync(path.join(output, `${prefix}-${port}.jsonl`),'utf8')
    .split('\n').filter(Boolean).map(line => { try { return JSON.parse(line) } catch { return null } }).filter(Boolean))
}

const report=[]
async function runLane(lane, iteration, levels) {
  const prefix = `${iteration}-${lane}`, agent = new http.Agent({ keepAlive:true, maxSockets:500 })
  const children = ports.map(port => {
    const env = { ...process.env, FUTSCOUT_PERF_LOCAL:'1', FUTSCOUT_INDEXED_CATALOGUE_READS:lane==='base' && baseArg ? '0' : '1', NEXT_TELEMETRY_DISABLED:'1',
      FUTSCOUT_LAB_DIST:lane==='base'?baseDist:candidateDist,
      DATABASE_URL:`${dsn}?application_name=perf-${port}`, SITE_URL:`http://127.0.0.1:${port}`,
      FUTSCOUT_PERF_TRACE_FILE:path.join(output,`${prefix}-${port}.jsonl`) }
    const err = fs.openSync(path.join(output,`${prefix}-${port}.log`),'w')
    const child = spawn(process.execPath,['--import',preload,next,'start','--hostname','127.0.0.1','--port',String(port)], { cwd:lane==='base' ? baseLab : lab,env,stdio:['ignore',err,err],windowsHide:true })
    fs.closeSync(err)
    return child
  })
  try {
    for (const port of ports) {
      for (let attempt=0;attempt<30;attempt++) {
        const ready=await request(agent,port,cases[0],`${prefix}-ready-${port}-${attempt}`)
        if (ready.ok) break
        assert(attempt<29, JSON.stringify(ready))
        await delay(600)
      }
      for (const [i,route] of [...cases, ...tabChecks].entries()) {
        const warm=await request(agent,port,route,`${prefix}-warm-${port}-${i}`)
        assert(warm.ok,JSON.stringify(warm))
      }
    }
    for (const clients of levels) {
      const before=await snapshotDb(), start=time()
      const rowPrefix=`${prefix}-${clients}-`
      const mem=[os.freemem()/2**20], waits=[]
      const interval=setInterval(()=>{
        mem.push(os.freemem()/2**20)
        void db.query(`SELECT count(*)::int sessions,count(*) FILTER(WHERE state='active')::int active,
          count(*) FILTER(WHERE wait_event_type='Lock')::int locks,count(*) FILTER(WHERE wait_event_type='IO')::int io
          FROM pg_stat_activity WHERE application_name IN ('perf-3138','perf-3139')`).then(({rows})=>waits.push(rows[0])).catch(()=>{})
      },700)
      const workload = await Promise.all(Array.from({ length:clients }, (_,i)=>(async()=>{
        await delay(Math.floor(i*2000/clients))
        const port=ports[i%ports.length]
        return [await request(agent,port,cases[i%cases.length],`${rowPrefix}${i}-0`),
          await request(agent,port,cases[(i+11)%cases.length],`${rowPrefix}${i}-1`)]
      })()))
      clearInterval(interval)
      const end=time(), after=await snapshotDb()
      await delay(1050)
      const raw=workload.flat(), events=readEvents(prefix), traces=events.filter(e=>e.kind==='request'&&e.key.startsWith(rowPrefix))
      const host=events.filter(e=>e.kind==='process'&&e.from>=start&&e.to<=end)
      const traceByKey=new Map(traces.map(t=>[t.key,t]))
      const joined=raw.map(row=>({ ...row, trace:traceByKey.get(row.key) }))
      const traced=joined.flatMap(row=>row.trace?[row.trace]:[])
      const peak = field => Math.max(0,...waits.map(row=>row[field]))
      const complete=raw.filter(r=>r.ok), successes=traced.filter(t=>t.complete)
      const record={ lane,iteration,clients,requests:raw.length,errors:raw.length-complete.length,elapsedMs:end-start,
        traceCoverage:traced.length,reactCoverage:successes.filter(t=>t.react.length).length,
        driverCoverage:successes.filter(t=>t.sql.length).length,
        p95:{ total:p95(raw.map(r=>r.totalMs)), ttfb:p95(complete.map(r=>r.ttfbMs)), clientSocketQueue:p95(complete.map(r=>r.socketQueueMs)),
          transfer:p95(complete.map(r=>r.receiveMs)), ingress:p95(successes.map(t=>t.ingressMs)), nodeWall:p95(successes.map(t=>t.nodeWallMs)),
          nodeOtherWall:p95(successes.map(t=>Math.max(0,t.nodeWallMs-rangeUnion([...t.pool,...t.sql,...t.react])))),
          acquisition:p95(successes.map(t=>rangeUnion(t.pool))),
          connectionHeld:p95(successes.filter(t=>t.held.length).map(t=>rangeUnion(t.held))), driverSql:p95(successes.filter(t=>t.sql.length).map(t=>rangeUnion(t.sql))),
          react:p95(successes.filter(t=>t.react.length).map(t=>rangeUnion(t.react))), flush:p95(successes.flatMap(t=>t.nodeFlushMs===null?[]:[t.nodeFlushMs])) },
        database:Object.fromEntries(Object.keys(before).map(k=>[k,Number(after[k])-Number(before[k])])),
        pgPeak:Object.fromEntries(['sessions','active','locks','io'].map(field=>[field,peak(field)])),
        averagePayloadBytes:complete.reduce((sum,r)=>sum+r.bytes,0)/(complete.length||1),
        hostFreeMiB: Math.min(...mem), process:{ cpuMs:host.reduce((sum,p)=>sum+p.cpuMs,0), gcMs:host.reduce((sum,p)=>sum+p.gcMs,0),
          gcCount:host.reduce((sum,p)=>sum+p.gcCount,0), rssPeakMiB:Math.max(0,...host.map(p=>p.rssMiB)), heapPeakMiB:Math.max(0,...host.map(p=>p.heapMiB)),
          eluMedian:median(host.map(p=>p.eventLoop)), loopP95MaxMs:Math.max(0,...host.map(p=>p.loopP95Ms)),windows:host.length },
      }
      fs.writeFileSync(path.join(output,`${rowPrefix}requests.json`),JSON.stringify(joined))
      report.push(record)
      fs.writeFileSync(path.join(output,'pairs.json'),JSON.stringify(report,null,2)+'\n')
      console.log(JSON.stringify(record))
      if (record.errors || record.hostFreeMiB<256 || (clients<500 && record.p95.total>10000)) break
      await delay(5000)
    }
  } finally {
    agent.destroy()
    await Promise.all(children.map(child=>new Promise(resolve=>{
      if (child.exitCode!==null || child.signalCode!==null) return resolve()
      child.once('exit',resolve)
      child.kill()
    })))
  }
}

try {
  for (const [iteration,lanes] of [['ab',['base','candidate']],['ba',['candidate','base']]]) {
    if (round === 'abba' || round === iteration) {
      for (const lane of lanes) await runLane(lane,iteration,[100,250,500])
    }
  }
  const at500=report.filter(r=>r.clients===500)
  if (at500.length===4 && at500.every(r=>r.errors===0 && r.p95.total<=10000 && r.hostFreeMiB>=512)) {
    await runLane('base','1000-check',[1000])
    if (report.at(-1).errors===0 && report.at(-1).p95.total<=10000 && report.at(-1).hostFreeMiB>=512) await runLane('candidate','1000-check',[1000])
  }
} finally { await db.end() }
