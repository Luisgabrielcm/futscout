import fs from 'node:fs/promises'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {publishRedStarReceipt as atomic} from './redStarReceipt'
import {weeklyCheckDue, prepareWeeklyCatalog, type NativeInput, type CatalogueIdentity} from '../lib/eaWeeklyCatalog'

export type WeeklyConfig = {schemaVersion:1;autoWrite:false;storageDir:string;manifestUrl:string;assetBaseUrl:string;baselineFile:string;catalogueFile:string;expectedSchemaHash:string}
type State = {lastSuccess:string;manifestHash:string;version:string;assetUrl:string;assetHash:string;planFile:string;plannerVersion:2;baselineHash:string}
const hash=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex')
const read=async<T>(p:string):Promise<T>=>JSON.parse(await fs.readFile(p,'utf8'))
export function officialSquadReference(xml:string,base:string) {
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('EA_WEEKLY_XML_ENTITY_REJECTED')
 const entries=[...xml.matchAll(/<squadInfo\s+platform="pc64"\s*>([\s\S]*?)<\/squadInfo>/g)]
 if(entries.length!==1)throw Error('EA_WEEKLY_PC64_REFERENCE_REQUIRED')
 const field=(name:string)=>{const values=[...entries[0][1].matchAll(new RegExp('<'+name+'>([^<]+)</'+name+'>','g'))];if(values.length!==1)throw Error('EA_WEEKLY_MANIFEST_FIELD');return values[0][1]}
 const version=field('dbMajor'),location=field('dbMajorLoc'),schemaHash=field('dbSchemaCRC')
 if(!/^\d+$/.test(version)||!/^fc\/fclive\/genxtitle\/roster\/pc64\/squads_\d{8}_\d+_\d+_[a-z0-9-]+\.bin$/.test(location)||location.split('_')[2]!==version)throw Error('EA_WEEKLY_MANIFEST_PATH_REJECTED')
 const root=new URL(base),url=new URL(location,root)
 if(root.protocol!=='https:'||root.hostname!=='eafc27.content.easports.com'||root.username||root.password||root.search||root.hash||url.origin!==root.origin||!url.pathname.startsWith(root.pathname))throw Error('EA_WEEKLY_OFFICIAL_ORIGIN_REQUIRED')
 return {version,url:url.href,schemaHash}
}
export async function boundedOfficialRead(url:string,limit:number,fetcher:typeof fetch=fetch) {
 const u=new URL(url)
 if(u.protocol!=='https:'||u.hostname!=='eafc27.content.easports.com'||u.username||u.password||u.search||u.hash)throw Error('EA_WEEKLY_OFFICIAL_ORIGIN_REQUIRED')
 const res=await fetcher(u,{redirect:'manual',signal:AbortSignal.timeout(30000)})
 if(res.status!==200){await res.body?.cancel();throw Error(res.status===429?'EA_WEEKLY_RATE_LIMIT_STOP':'EA_WEEKLY_HTTP_STOP:'+res.status)}
 const size=res.headers.get('content-length')
 if(size&&(!/^\d+$/.test(size)||Number(size)>limit)){await res.body?.cancel();throw Error('EA_WEEKLY_DOWNLOAD_LIMIT')}
 if(!res.body)throw Error('EA_WEEKLY_EMPTY_BODY')
 const reader=res.body.getReader(),chunks:Uint8Array[]=[];let bytes=0
 try{for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.length;if(bytes>limit)throw Error('EA_WEEKLY_DOWNLOAD_LIMIT');chunks.push(r.value)}}catch(e){await reader.cancel();throw e}finally{reader.releaseLock()}
 return Buffer.concat(chunks)
}
/** Local preparation only. No database client, writer, environment mutation or scheduler activation. */
export async function runWeeklyRosterCheck(config:WeeklyConfig,decode:(bytes:Buffer,reference:{version:string;schemaHash:string})=>Promise<Omit<NativeInput,'sha256'|'detectedAt'>>,options:{manual?:boolean;now?:Date;fetcher?:typeof fetch}={}) {
 if(config.schemaVersion!==1||config.autoWrite!==false)throw Error('EA_WEEKLY_READ_ONLY_REQUIRED')
 const now=options.now??new Date(),root=path.resolve(config.storageDir)
 await fs.mkdir(root,{recursive:true})
 const lock=path.join(root,'.weekly-lock');await fs.mkdir(lock) // Never take over a stale/active lock automatically.
 try{
  let state:State|null=null
  try{state=await read<State>(path.join(root,'weekly-state.json'))}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  const pending=path.join(root,'pending.json')
  try{const p=await read<{status:string}>(pending);if(p.status==='PENDING')throw Error('EA_WEEKLY_RECONCILE_PENDING')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  if(!weeklyCheckDue(state?.lastSuccess??null,now,options.manual))return{status:'NOT_DUE',databaseWrites:0,requests:0}
  const manifest=await boundedOfficialRead(config.manifestUrl,512*1024,options.fetcher),manifestHash=hash(manifest)
  const ref=officialSquadReference(manifest.toString('utf8'),config.assetBaseUrl)
  if(ref.schemaHash!==config.expectedSchemaHash)throw Error('EA_WEEKLY_SCHEMA_CHANGED_REVIEW_REQUIRED')
  const seed=await read<NativeInput>(config.baselineFile)
  if(Number(ref.version)<Number(state?.version??seed.version))throw Error('EA_WEEKLY_VERSION_REGRESSION')
  if(ref.version===state?.version&&state.assetUrl!==ref.url)throw Error('EA_WEEKLY_SAME_VERSION_DIFFERENT_ASSET_REVIEW')
  if(ref.version===state?.version&&state.plannerVersion===2){
   await atomic(path.join(root,'weekly-state.json'),JSON.stringify({...state,lastSuccess:now.toISOString(),manifestHash}))
   return{status:'UNCHANGED_NO_CATALOGUE_WRITES',version:ref.version,databaseWrites:0,requests:1}
  }
  const baseline=state ? await read<NativeInput>(path.join(root,state.version,'input.json')) : seed
  if(state && (baseline.sha256!==state.assetHash || baseline.version!==state.version))throw Error('EA_WEEKLY_BASELINE_CHECKPOINT_MISMATCH')
  const versionRoot=path.join(root,ref.version);await fs.mkdir(versionRoot,{recursive:true})
  const assetFile=path.join(versionRoot,'squads.original.bin'),receiptFile=path.join(versionRoot,'source.json')
  let bytes:Buffer,cached=false
  try{const receipt=await read<{sha256:string;url:string}>(receiptFile);bytes=await fs.readFile(assetFile);if(receipt.url!==ref.url||hash(bytes)!==receipt.sha256)throw Error('EA_WEEKLY_CACHED_ASSET_CHANGED');cached=true}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e
   try{await fs.access(assetFile);throw Error('EA_WEEKLY_ORPHAN_ASSET_RECONCILE')}catch(p){if((p as NodeJS.ErrnoException).code!=='ENOENT')throw p}
   bytes=await boundedOfficialRead(ref.url,16*1024*1024,options.fetcher);await fs.writeFile(assetFile,bytes,{flag:'wx'});await atomic(receiptFile,JSON.stringify({...ref,sha256:hash(bytes),bytes:bytes.length,detectedAt:now.toISOString(),publicationDate:null}))
  }
  const decodedFile=path.join(versionRoot,'input.json');let input:NativeInput
  try{input=await read<NativeInput>(decodedFile);if(input.sha256!==hash(bytes)||input.version!==ref.version)throw Error('EA_WEEKLY_CACHED_PARSE_CHANGED')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e
   input={...await decode(bytes,ref),sha256:hash(bytes),detectedAt:now.toISOString()};await fs.writeFile(decodedFile,JSON.stringify(input),{flag:'wx'})
  }
  const catalogue=await read<CatalogueIdentity[]>(config.catalogueFile),prepared=prepareWeeklyCatalog(baseline,input,catalogue)
  const planFile=path.join(versionRoot,'plan.json'),next:State={lastSuccess:now.toISOString(),manifestHash,version:ref.version,assetUrl:ref.url,assetHash:input.sha256,planFile,plannerVersion:2,baselineHash:baseline.sha256}
  await atomic(pending,JSON.stringify({status:'PENDING',before:state,after:next,snapshotId:prepared.snapshot.id}))
  await atomic(planFile,JSON.stringify(prepared));await atomic(path.join(root,'weekly-state.json'),JSON.stringify(next))
  await atomic(pending,JSON.stringify({status:'PREPARATION_CONFIRMED',snapshotId:prepared.snapshot.id,databaseWrites:0}))
  return{status:'PREPARED_NOT_PUBLISHED',version:ref.version,counts:prepared.diff.counts,planFile,requests:cached?1:2,databaseWrites:0}
 }finally{await fs.rmdir(lock)}
}
