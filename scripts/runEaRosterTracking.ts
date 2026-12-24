// Local worker only. No dotenv, Prisma, sync writer, child process or paid API.
import fs from 'node:fs/promises'
import path from 'node:path'
import { makeRosterSnapshot, trackingHash, type TrackingScope, type TrackedPlayer } from '../lib/eaRosterTracking'
import { trackCareerReaderPlayers } from '../services/eaRosterTrackingAdapters'
import { inspectLocalEaFile, probeOfficialEaUpdate, type OfficialProbeSpec, type OfficialProbeState } from '../services/eaUpdateDetection'
import { reconcileTracking, trackSnapshot } from '../services/eaRosterTrackingStore'
import { publishRedStarReceipt as atomic } from '../services/redStarReceipt'

type Config = { schemaVersion: 1; storageDir: string; currentEdition: string; autoWrite: false;
  watch: { id: string; directory: string; prefix: string; suffix?: string; edition: string;kind?:'SQUADS'|'CAREER_SAVE' }[];
  officialProbe?: OfficialProbeSpec & { enabled: boolean; edition: string } }
const json = async (file: string) => JSON.parse(await fs.readFile(file, 'utf8'))
async function boundedJson(file: string) { if ((await fs.stat(file)).size > 64 * 1024 * 1024) throw Error('EA_TRACKING_JSON_LIMIT'); return json(file) }
let errorRoot:string|undefined
async function main() {
  const [mode, configFile, inputFile, ...extra] = process.argv.slice(2)
  if (!['scan', 'ingest', 'reconcile', 'review'].includes(mode) || !configFile || extra.length || mode !== 'ingest' && inputFile || mode === 'ingest' && !inputFile || process.argv.includes('--write')) throw Error('EA_TRACKING_EXPLICIT_READ_ONLY_COMMAND_REQUIRED')
  const config = await boundedJson(configFile) as Config
  if (config.schemaVersion !== 1 || config.autoWrite !== false || !/^FC\d{2,3}$/.test(config.currentEdition) || !config.storageDir || !Array.isArray(config.watch) || config.watch.length > 16) throw Error('EA_TRACKING_CONFIG_INVALID')
  const root = path.resolve(path.dirname(path.resolve(configFile)), config.storageDir)
  await fs.mkdir(root, { recursive: true })
  errorRoot=root
  if (mode === 'reconcile') { console.log(JSON.stringify(await reconcileTracking(root))); return }
  if (mode === 'review') {
    const {readTrackingDashboard}=await import('../services/eaRosterTrackingStore')
    const status=await readTrackingDashboard(root)
    let detection:{results:{status:string;source:string;edition:string}[]}|null=null
    try{detection=await boundedJson(path.join(root,'detection-status.json'))}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    let pending:Record<string,{source:string;edition:string;sha256:string;status:string}>={}
    try{pending=await boundedJson(path.join(root,'pending-detections.json'))}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    const changed=Object.values(pending)
    const body={currentEdition:config.currentEdition,snapshotId:status?.snapshotId??null,rosterVersion:status?.rosterVersion??null,changes:status?.counts??null,
      changedSources:changed.map(r=>({source:r.source,edition:r.edition,sha256:r.sha256,status:r.status})),lastScanAvailable:detection!==null,officialFreshness:'NOT_RECHECKED_WITHOUT_AUTHORIZED_OFFICIAL_METADATA_SOURCE',
      careerRequired:changed.some(r=>config.watch.find(w=>w.id===r.source)?.kind==='SQUADS')?'ONLY_IF_NEW_ROSTER_ECONOMICS_ARE_NEEDED;_CONFIRM_ROSTER_AND_USE_NATIVE_GAME_SAVE':'NO_NEW_CAREER_REQUIRED_BY_THIS_CHECK',automaticWrites:false}
    const hash=trackingHash(body),file=path.join(root,'fortnight-review.json');let previous:{hash:string}|null=null
    try{previous=await boundedJson(file)}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    if(previous?.hash===hash){console.log(JSON.stringify({status:'UNCHANGED_NO_NEW_REVIEW_WRITE',databaseWrites:0}));return}
    await atomic(file,JSON.stringify({hash,at:new Date().toISOString(),...body}));console.log(JSON.stringify({status:'REVIEW_READY',...body,databaseWrites:0}));return
  }
  if (mode === 'ingest') {
    const input = await boundedJson(inputFile) as { scope: TrackingScope; exportFile: string; exportSha256: string; sourceFileSha256: string;
      rosterVersion: string | null; updatedAt: string | null; expectedPlayers: number | null; parserValidated: boolean; complete: boolean; parserErrors: string[]; format: 'CAREER_READER_JSON' | 'CANONICAL_JSON'; catalogueFile?: string }
    const exportFile = path.resolve(path.dirname(path.resolve(inputFile)), input.exportFile)
    if((await fs.stat(exportFile)).size>64*1024*1024)throw Error('EA_TRACKING_JSON_LIMIT')
    const bytes = await fs.readFile(exportFile)
    if (bytes.length > 64 * 1024 * 1024 || (await import('node:crypto')).createHash('sha256').update(bytes).digest('hex') !== input.exportSha256) throw Error('EA_TRACKING_EXPORT_HASH_CHANGED')
    const decoded = JSON.parse(bytes.toString()) as unknown
    if (!Array.isArray(decoded)) throw Error('EA_TRACKING_EXPORT_ARRAY_REQUIRED')
    const players: TrackedPlayer[] = input.format === 'CAREER_READER_JSON' ? trackCareerReaderPlayers(decoded) : input.format === 'CANONICAL_JSON' ? decoded : (() => { throw Error('EA_TRACKING_EXPORT_FORMAT_NOT_SUPPORTED') })()
    const snapshot = makeRosterSnapshot({ scope: input.scope, fileSha256: input.sourceFileSha256, rosterVersion: input.rosterVersion,
      updatedAt: input.updatedAt, detectedAt: new Date().toISOString(), proof: { complete: input.complete, expectedPlayers: input.expectedPlayers, parserValidated: input.parserValidated, errors: input.parserErrors }, players })
    const catalogue = input.catalogueFile ? await boundedJson(path.resolve(path.dirname(path.resolve(inputFile)), input.catalogueFile)) : undefined
    const result=await trackSnapshot(root, snapshot, config.currentEdition, catalogue)
    if('accepted' in result&&result.accepted||result.status==='ALREADY_OBSERVED'){
      const ackFile=path.join(root,'acknowledged-sources.json');let ack:Record<string,boolean>={}
      try{ack=await json(ackFile)}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
      if(!ack[snapshot.fileSha256]){ack[snapshot.fileSha256]=true;await atomic(ackFile,JSON.stringify(ack))}
    }
    console.log(JSON.stringify(result)); return
  }
  const cacheFile=path.join(root,'detections.json')
  let cache: Record<string, string> = {}; try { cache = await json(cacheFile) } catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  const inboxFile=path.join(root,'pending-detections.json');let inbox:Record<string,{source:string;edition:string;sha256:string;status:string}>={},ack:Record<string,boolean>={}
  try{inbox=await boundedJson(inboxFile)}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  const beforeInbox=trackingHash(inbox)
  try{ack=await boundedJson(path.join(root,'acknowledged-sources.json'))}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  for(const [key,item]of Object.entries(inbox))if(ack[item.sha256])delete inbox[key]
  const results: { source: string; edition: string; file: string; status: string; sha256: string | null; bytes: number }[] = []
  let files=0, budget=0
  for (const spec of [...config.watch].sort((a,b)=>Number(b.edition===config.currentEdition)-Number(a.edition===config.currentEdition))) {
    if(!spec.id||!spec.prefix||!spec.directory||!/^FC\d{2,3}$/.test(spec.edition))throw Error('EA_TRACKING_WATCH_INVALID')
    for(const file of await fs.readdir(spec.directory,{withFileTypes:true})){
      if(!file.isFile()||!file.name.startsWith(spec.prefix)||spec.suffix&&!file.name.endsWith(spec.suffix))continue
      if(++files>32)throw Error('EA_TRACKING_LOCAL_FILE_BUDGET_EXCEEDED')
      const full=path.join(spec.directory,file.name),key=trackingHash({source:spec.id,path:path.resolve(full)}),stat=await fs.stat(full)
      budget+=stat.size;if(budget>128*1024*1024)throw Error('EA_TRACKING_LOCAL_BYTE_BUDGET_EXCEEDED')
      const signal=await inspectLocalEaFile(full,cache[key]??null);if(signal.sha256)cache[key]=signal.sha256
      if(signal.sha256&&!ack[signal.sha256]){
        const pendingKey=trackingHash({source:spec.id,sha256:signal.sha256})
        inbox[pendingKey]??={source:spec.id,edition:spec.edition,sha256:signal.sha256,status:signal.status==='CHANGED_REQUIRES_EXPORT'?'CHANGED_AWAITING_VERIFIED_EXPORT':'UNRECONCILED_HASH_REQUIRES_BASELINE'}
        if(Object.keys(inbox).length>128)throw Error('EA_TRACKING_PENDING_QUEUE_LIMIT')
      }
      results.push({source:spec.id,edition:spec.edition,file:file.name,status:signal.status,sha256:signal.sha256,bytes:signal.bytes})
    }
  }
  let probe: unknown=null
  if(config.officialProbe?.enabled&&config.officialProbe.edition===config.currentEdition){
    let prior:OfficialProbeState={};try{prior=await json(path.join(root,'official-probe.json'))}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    try{probe=await probeOfficialEaUpdate(config.officialProbe,prior)}catch(e){await atomic(path.join(root,'official-probe.json'),JSON.stringify({...prior,nextCheckAt:new Date(Date.now()+3600000).toISOString(),status:'OPERATIONAL_ERROR_COOLDOWN'}));throw e}
    await atomic(path.join(root,'official-probe.json'),JSON.stringify(probe))
  }
  await atomic(cacheFile,JSON.stringify(cache))
  if(beforeInbox!==trackingHash(inbox))await atomic(inboxFile,JSON.stringify(inbox))
  await atomic(path.join(root,'detection-status.json'),JSON.stringify({schemaVersion:1,checkedAt:new Date().toISOString(),results,officialProbe:probe,
    status:'DETECTION_ONLY_ACQUISITION_AND_INGEST_SEPARATE',databaseWrites:0}))
  console.log(JSON.stringify({files,bytesHashed:budget,changed:results.filter(r=>r.status==='CHANGED_REQUIRES_EXPORT').length,pendingReview:Object.keys(inbox).length,officialProbe:probe,databaseWrites:0}))
}
main().catch(async error=>{const code=/^EA_TRACKING_[A-Z_]+$/.test(error?.message??'')?error.message:'EA_TRACKING_OPERATION_FAILED_NO_AUTOMATIC_RETRY';if(errorRoot)try{await atomic(path.join(errorRoot,'error-status.json'),JSON.stringify({code,at:new Date().toISOString(),databaseWrites:0}))}catch{/* Keep the original failure; never substitute a successful empty snapshot. */}console.error(code);process.exitCode=1})
