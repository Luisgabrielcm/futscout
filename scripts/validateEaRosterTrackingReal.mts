// Offline validation only: existing JSON exports, never binary decoding or DB access.
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { makeRosterSnapshot, compareRosterSnapshots, trackingHash, type TrackingScope } from '../lib/eaRosterTracking'
import { trackCareerReaderPlayers } from '../services/eaRosterTrackingAdapters'
import { trackSnapshot } from '../services/eaRosterTrackingStore'

type Source = { id:string; file:string; scope:TrackingScope; expectedPlayers:number; complete:boolean; version:string|null; updatedAt:string|null; sourceSha256:string; evidence:string }
type Config = { output:string; catalogue:string; baseline:string; sources:Source[]; knownFictionalEaIds:string[]; knownGeneratedEaIds:string[] }
async function read(file:string) { if((await fs.stat(file)).size>128*1024*1024)throw Error('EA_TRACKING_VALIDATION_FILE_LIMIT');return JSON.parse(await fs.readFile(file,'utf8')) }
const digest=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
async function main(){
 const [configFile,...extra]=process.argv.slice(2);if(!configFile||extra.length)throw Error('CONFIG_REQUIRED')
 const config=await read(configFile) as Config,root=path.resolve(config.output);await fs.mkdir(root,{recursive:true})
 const cat=await read(config.catalogue) as {readAt:string;catalog:{id:string;externalId:string|null;dateOfBirth:string|null}[]}
 const catalogue=cat.catalog.filter(r=>r.externalId).map(r=>({playerId:r.id,eaId:r.externalId!,birthDate:r.dateOfBirth?.slice(0,10)??null}))
 const local=new Map<string,typeof catalogue>();for(const p of catalogue)local.set(p.eaId,[...(local.get(p.eaId)??[]),p])
 const fictional=new Set(config.knownFictionalEaIds),generated=new Set(config.knownGeneratedEaIds)
 const snapshots=new Map<string,ReturnType<typeof makeRosterSnapshot>>(),summaries=[],playerManifest=[]
 for(const source of config.sources){
  const parsed=await read(source.file)
  const raw:Record<string,unknown>[]=Array.isArray(parsed)&&parsed[0]?.name&&Array.isArray(parsed[0]?.records)?parsed.find((t:{name:string})=>t.name==='players')?.records:parsed
  if(!Array.isArray(raw))throw Error('PLAYERS_ARRAY_REQUIRED')
  const players=trackCareerReaderPlayers(raw)
  const snapshot=makeRosterSnapshot({scope:source.scope,fileSha256:source.sourceSha256,rosterVersion:source.version,updatedAt:source.updatedAt,
   detectedAt:new Date().toISOString(),proof:{complete:source.complete,expectedPlayers:source.expectedPlayers,parserValidated:true,errors:[]},players})
  snapshots.set(source.id,snapshot)
  const first=await trackSnapshot(path.join(root,'checkpoints'),snapshot,'FC27',catalogue)
  const repeat=await trackSnapshot(path.join(root,'checkpoints'),snapshot,'FC27',catalogue)
  const coverage:Record<string,{provided:number;positive:number;zero:number;missing:number}>={}
  for(const field of [...new Set(raw.flatMap(r=>Object.keys(r)))].sort()){
   const values=raw.map(r=>r[field]);coverage[field]={provided:values.filter(v=>typeof v==='number'&&Number.isFinite(v)).length,positive:values.filter(v=>typeof v==='number'&&v>0).length,zero:values.filter(v=>v===0).length,missing:values.filter(v=>typeof v!=='number'||!Number.isFinite(v)).length}
  }
  const genders={men:players.filter(r=>r.gender==='0').length,women:players.filter(r=>r.gender==='1').length,unknown:players.filter(r=>r.gender===null).length}
  const partial=makeRosterSnapshot({...snapshot,proof:{...snapshot.proof,complete:false},detectedAt:new Date().toISOString()})
  const rejected=compareRosterSnapshots(snapshot,partial)
  summaries.push({source:source.id,scope:source.scope,evidence:source.evidence,sourceSha256:source.sourceSha256,exportSha256:digest(await fs.readFile(source.file)),players:players.length,genders,
   matchedCatalogue:players.filter(p=>local.has(p.eaId)).length,missingCatalogue:players.filter(p=>!local.has(p.eaId)).length,
   identityConflicts:players.filter(p=>{const c=local.get(p.eaId);return c&&(c.length>1||c[0].birthDate&&p.birthDate&&c[0].birthDate!==p.birthDate)}).length,
   coverage,initial:first,repeat:repeat.status,partialSourceRejected:!rejected.accepted&&rejected.counts.REMOVED===0})
 }
 const baseline=snapshots.get(config.baseline);if(!baseline||baseline.scope.kind!=='SQUADS')throw Error('COMPLETE_SQUADS_BASELINE_REQUIRED')
 const baselineIds=new Set(baseline.players.map(p=>p.eaId)),all=new Set([...snapshots.values()].flatMap(s=>s.players.map(p=>p.eaId)))
 for(const p of baseline.players){const c=local.get(p.eaId)??[];playerManifest.push({eaId:p.eaId,gender:p.gender,identityClass:fictional.has(p.eaId)?'KNOWN_FICTIONAL':generated.has(p.eaId)?'KNOWN_GENERATED':'NOT_CLASSIFIED_BY_ROSTER_PRESENCE',catalogueIds:c.map(r=>r.playerId),status:c.length===0?'APPROVAL_REQUIRED_NEW_CANDIDATE':c.length>1?'CONFLICT_DUPLICATE_EA_ID':c[0].birthDate&&p.birthDate&&c[0].birthDate!==p.birthDate?'CONFLICT_BIRTH_DATE':'MATCHED_EA_ID_COMPATIBLE',databaseWrites:0})}
 const compatibleComparisons=[]
 for(const [aId,a]of snapshots)for(const[bId,b]of snapshots)if(aId<bId){const d=compareRosterSnapshots(a,b);compatibleComparisons.push({a:aId,b:bId,accepted:d.accepted,reason:d.reason,counts:d.counts,note:'Cross-source/career differences are not official roster updates'})}
 const summary={at:new Date().toISOString(),catalogueReadAt:cat.readAt,cataloguePlayers:cat.catalog.length,baseline:config.baseline,baselineMeaning:'AVAILABLE_IN_THIS_OFFICIAL_ROSTER_VERSION_NOT_PROOF_OF_LATEST_SERVER_VERSION_OR_CAREER_INITIALIZATION',sources:summaries,comparisons:compatibleComparisons,
  catalogueAbsentFromBaseline:catalogue.filter(c=>!baselineIds.has(c.eaId)).length,catalogueAbsentFromAllConsultedSources:catalogue.filter(c=>!all.has(c.eaId)).length,
  historicalEditionClassification:'ABSENCE_FROM_CURRENT_BASELINE_IS_NOT_PROOF_OF_HISTORICAL_ONLY_OR_RETIREMENT',knownFictionalInBaseline:baseline.players.filter(p=>fictional.has(p.eaId)).length,knownGeneratedInBaseline:baseline.players.filter(p=>generated.has(p.eaId)).length,
  unknownIdentityKind:baseline.players.filter(p=>!fictional.has(p.eaId)&&!generated.has(p.eaId)).length,
  officialTemporalUpdateValidation:'NO_TWO_COMPLETE_SAME_LINEAGE_OFFICIAL_VERSIONS_IN_CONFIG; RETURNED_AND_TEMPORAL_CHANGES_REMAIN_SYNTHETICALLY_TESTED',databaseWrites:0,networkRequests:0}
 await fs.writeFile(path.join(root,'report.private.json'),JSON.stringify(summary,null,2))
 await fs.writeFile(path.join(root,'current-fc27-candidates.private.json'),JSON.stringify(playerManifest,null,2))
 await fs.writeFile(path.join(root,'validation-receipt.json'),JSON.stringify({reportSha256:trackingHash(summary),manifestSha256:trackingHash(playerManifest),databaseWrites:0,networkRequests:0},null,2))
 console.log(JSON.stringify({baseline:config.baseline,sources:summaries.map(s=>({source:s.source,players:s.players,genders:s.genders,matched:s.matchedCatalogue,missing:s.missingCatalogue,conflicts:s.identityConflicts,repeat:s.repeat,partialRejected:s.partialSourceRejected})),catalogueAbsentFromBaseline:summary.catalogueAbsentFromBaseline,databaseWrites:0}))
}
main().catch(e=>{console.error(e instanceof Error?e.message:'VALIDATION_FAILED');process.exitCode=1})
