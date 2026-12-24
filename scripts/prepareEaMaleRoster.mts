// One new pending Squads parse; all other sources are reused JSON exports. No DB/network.
import fs from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {trackingHash,makeRosterSnapshot} from '../lib/eaRosterTracking'
import {trackCareerReaderPlayers} from '../services/eaRosterTrackingAdapters'
import {trackSnapshot} from '../services/eaRosterTrackingStore'
import {mapEARatingsPlayer} from '../mappers/mapEARatingsPlayer'
import {normalizePlayer} from '../normalizers/normalizePlayer'
import type {EARatingsPlayer} from '../types/eaRatingsPlayer'
type CachedRatingsPlayer=EARatingsPlayer&{gender?:{id?:number}}
type Row=Record<string,string|number|null>
type Table={name:string;records:Row[];validRecords:number}
type Config={output:string;pendingFile:string;pendingSha256:string;readerModule:string;metadata:string;baselineTables:string;catalogue:string;staticPlayers:string;playerNames:string;priorIdentityManifest:string;officialCapture?:string;economicPlayers?:string;trackingRoot?:string;baselineSha256?:string}
async function read(file:string){return JSON.parse(await fs.readFile(file,'utf8'))}
const equalPerson=(a:Row,b:Row)=>['playerid','birthdate','firstnameid','lastnameid','gender','nationality'].every(k=>a[k]!=null&&a[k]===b[k])
async function main(){
 const [configFile]=process.argv.slice(2);if(!configFile)throw Error('CONFIG_REQUIRED')
 const c=await read(configFile) as Config;await fs.mkdir(c.output,{recursive:true})
 const bytes=await fs.readFile(c.pendingFile),sha=(await import('node:crypto')).createHash('sha256').update(bytes).digest('hex')
 if(sha!==c.pendingSha256)throw Error('PENDING_SOURCE_HASH_CHANGED')
 const reader=await import(pathToFileURL(c.readerModule).href) as {parseMetadataXml(s:string):unknown;parseEaFile(b:Uint8Array,o:object):{warnings:unknown[];databases:{tables:Table[]}[]}}
 const cache=path.join(c.output,'pending-tables.private.json');let tables:Table[]
 try{const saved=await read(cache);if(saved.sourceSha256!==sha)throw Error('CACHED_PARSE_SOURCE_CHANGED');tables=saved.tables}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e
  const parsed=reader.parseEaFile(bytes,{metadata:reader.parseMetadataXml(await fs.readFile(c.metadata,'utf8')),tables:['players','teams','leagues','teamplayerlinks','leagueteamlinks']})
  if(parsed.warnings.length)throw Error('NEW_SQUADS_PARSER_WARNINGS');tables=parsed.databases.flatMap(d=>d.tables)
  for(const t of tables)if(t.validRecords!==t.records.length)throw Error('NEW_SQUADS_INCOMPLETE_TABLE')
  await fs.writeFile(cache,JSON.stringify({sourceSha256:sha,tables}),{flag:'wx'})
 }
 const rows=tables.find(t=>t.name==='players')!.records,baseTables=await read(c.baselineTables) as Table[],base=baseTables.find(t=>t.name==='players')!.records
 const unique=(rs:Row[])=>{const m=new Map(rs.map(r=>[String(r.playerid),r]));if(m.size!==rs.length)throw Error('DUPLICATE_EA_ID');return m}
 const before=unique(base),after=unique(rows),counts={ADDED:0,REMOVED:0,UPDATED:0,UNCHANGED:0,CONFLICT:0,RETURNED:0},fields:Record<string,number>={},deltas=[]
 const tableEquivalence=Object.fromEntries(tables.map(t=>{const old=baseTables.find(b=>b.name===t.name);return[t.name,!!old&&trackingHash(t.records.map(r=>trackingHash(r)).sort())===trackingHash(old.records.map(r=>trackingHash(r)).sort())]}))
 for(const id of new Set([...before.keys(),...after.keys()])){const a=before.get(id),b=after.get(id);let action:keyof typeof counts=!a?'ADDED':!b?'REMOVED':'UNCHANGED';const changes=[]
  if(a&&b){if(a.birthdate!==b.birthdate||a.gender!==b.gender)action='CONFLICT';else{for(const k of new Set([...Object.keys(a),...Object.keys(b)]))if(trackingHash(a[k]??null)!==trackingHash(b[k]??null)){changes.push({field:k,before:a[k]??null,after:b[k]??null});fields[k]=(fields[k]??0)+1}if(changes.length)action='UPDATED'}}
  counts[action]++;if(action!=='UNCHANGED')deltas.push({eaId:id,gender:(b??a)!.gender,action,changes,promotionAllowed:false})
 }
 const cat=(await read(c.catalogue)).catalog as {id:string;externalId:string|null;dateOfBirth:string|null;name:string}[],local=new Map(cat.filter(r=>r.externalId).map(r=>[r.externalId!,r]))
 const staticMap=unique(await read(c.staticPlayers)),names=new Map((await read(c.playerNames) as Row[]).map(r=>[Number(r.nameid),String(r.name??'')]))
 const pendingNames=new Map(names),nameCache=path.join(c.output,'pending-dynamic-names.private.json');let dynamic:Row[]
 try{const saved=await read(nameCache);if(saved.sourceSha256!==sha)throw Error('CACHED_NAMES_SOURCE_CHANGED');dynamic=saved.records}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e
  const parsed=reader.parseEaFile(bytes,{metadata:reader.parseMetadataXml(await fs.readFile(c.metadata,'utf8')),tables:['dcplayernames']});if(parsed.warnings.length)throw Error('NAME_TABLE_PARSER_WARNINGS')
  const t=parsed.databases.flatMap(d=>d.tables).find(t=>t.name==='dcplayernames');if(!t||t.validRecords!==t.records.length)throw Error('INCOMPLETE_NAME_TABLE');dynamic=t.records;await fs.writeFile(nameCache,JSON.stringify({sourceSha256:sha,records:dynamic}),{flag:'wx'})
 }
 const baseDynamic=baseTables.find(t=>t.name==='dcplayernames')?.records??[]
 tableEquivalence.dcplayernames=trackingHash(baseDynamic.map(r=>trackingHash(r)).sort())===trackingHash(dynamic.map(r=>trackingHash(r)).sort())
 // The existing official export includes its own dynamic name dictionary. Reuse it,
 // rather than inventing labels for IDs absent from the older static dictionary.
 for(const r of baseTables.find(t=>t.name==='dcplayernames')?.records??[])if(typeof r.name==='string')names.set(Number(r.nameid),r.name)
 for(const r of dynamic)if(typeof r.name==='string')pendingNames.set(Number(r.nameid),r.name)
 for(const [id,a]of before){const b=after.get(id);if(!b)continue;const name=(r:Row,n:Map<number,string>)=>[n.get(Number(r.firstnameid)),n.get(Number(r.lastnameid))].filter(Boolean).join(' '),old=name(a,names),next=name(b,pendingNames)
  if(old!==next){fields.resolvedDisplayName=(fields.resolvedDisplayName??0)+1;const existing=deltas.find(d=>d.eaId===id);if(existing)existing.changes.push({field:'resolvedDisplayName',before:old,after:next});else{counts.UNCHANGED--;counts.UPDATED++;deltas.push({eaId:id,gender:b.gender,action:'UPDATED',changes:[{field:'resolvedDisplayName',before:old,after:next}],promotionAllowed:false})}}
 }
 const prior=await read(c.priorIdentityManifest) as {eaId:string;identityClass:string;professionalStatus?:string}[],fictional=new Set(prior.filter(r=>r.identityClass==='FICTIONAL_GAME_PLAYER').map(r=>String(r.eaId)))
 const retired=new Set(prior.filter(r=>r.professionalStatus==='CONFIRMED_RETIRED').map(r=>String(r.eaId)))
 const official=new Map<string,CachedRatingsPlayer>()
 if(c.officialCapture){const pages=(await read(path.join(c.officialCapture,'manifest.private.json'))).pages as {file:string}[];for(const page of pages)for(const p of (await read(path.join(c.officialCapture,page.file))).players as CachedRatingsPlayer[])official.set(String(p.id),p)}
 const economic=c.economicPlayers?unique(await read(c.economicPlayers)):new Map<string,Row>()
 const normalizedName=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'')
 const teams=new Map(baseTables.find(t=>t.name==='teams')!.records.map(r=>[r.teamid,r])),leagues=new Map(baseTables.find(t=>t.name==='leagues')!.records.map(r=>[r.leagueid,r])),links=baseTables.find(t=>t.name==='teamplayerlinks')!.records,leagueLinks=baseTables.find(t=>t.name==='leagueteamlinks')!.records
 const memberships=new Map<string,Row[]>();for(const l of links){const id=String(l.playerid);memberships.set(id,[...(memberships.get(id)??[]),l])}
 const manifest=base.map(r=>{const id=String(r.playerid),l=local.get(id),dob=new Date(Date.UTC(1582,9,14)+Number(r.birthdate)*86400000).toISOString().slice(0,10),staticPerson=staticMap.get(id)
  const fullName=[names.get(Number(r.firstnameid)),names.get(Number(r.lastnameid))].filter(Boolean).join(' '),rating=official.get(id),normalizedRating=rating?normalizePlayer(mapEARatingsPlayer(rating)):null
  const ratingCompatible=rating&&Number(rating.gender?.id)===0&&normalizedRating?.dateOfBirth?.toISOString().slice(0,10)===dob&&normalizedName(fullName)!==''&&normalizedName(fullName)===normalizedName([rating.firstName,rating.lastName].filter(Boolean).join(' '))&&Number(rating.nationality?.id)===r.nationality
  const careerPerson=economic.get(id)
  const evidence=staticPerson&&equalPerson(r,staticPerson)?'EA_ID_PERSON_MATCH_STATIC_AND_OFFICIAL_ROSTER':l&&l.dateOfBirth?.slice(0,10)===dob?'EA_ID_PERSON_MATCH_EXISTING_CATALOGUE':ratingCompatible?'EA_ID_NAME_BIRTH_NATIONALITY_MATCH_OFFICIAL_RATINGS_CACHE':careerPerson&&equalPerson(r,careerPerson)?'EA_ID_PERSON_MATCH_OFFICIAL_ROSTER_AND_EXISTING_CAREER':null
  const category=r.gender===1?'WOMEN_DEFERRED':r.gender!==0?'GENDER_REVIEW':fictional.has(id)?'FICTIONAL_GAME_ONLY':evidence?'CORROBORATED_MALE_PERSON':'MALE_PERSON_REVIEW'
  const clubs=(memberships.get(id)??[]).map(t=>({eaTeamId:t.teamid,name:teams.get(t.teamid)?.teamname??null,leagues:leagueLinks.filter(q=>q.teamid===t.teamid).map(q=>({eaLeagueId:q.leagueid,name:leagues.get(q.leagueid)?.leaguename??null}))}))
  const money=economic.get(id),economicReference=money&&equalPerson(r,money)&&Number(money.wage)>0?{salaryRaw:money.wage,currency:'EUR',period:'WEEK',unitValidation:'USER_CONFIRMED',contractYear:money.contractvaliduntil,contractPrecision:'YEAR',clauseRaw:money.releaseclause,clauseStatus:Number(money.releaseclause)>0?'YES':'UNKNOWN',source:'ECONOMICO_A',notDocumentaryRealContract:true}:null
  const economicRetentionReason=economicReference?null:!money?'ABSENT_FROM_ECONOMICO_A':!equalPerson(r,money)?'PERSONAL_DATA_DIFFER_IN_CAREER':'NO_POSITIVE_WAGE_IN_CAREER'
  return{eaId:id,name:fullName||l?.name||null,gender:r.gender,birthDate:dob,nationalityEaId:r.nationality,category,identityEvidence:evidence,playerId:l?.id??null,priority:r.gender===0&&!fictional.has(id),inclusion:!l&&category==='CORROBORATED_MALE_PERSON'?'PREPARED_REQUIRES_APPROVAL':!l&&r.gender===1?'DEFERRED_WOMEN':!l?'HOLD':'EXISTING_PRESERVED',clubs,rawGame:r,economicReference,economicRetentionReason,photoReference:ratingCompatible?rating?.avatarUrl??null:null,realStatistics:null,retiredConfirmed:retired.has(id),salaryRealPolicy:retired.has(id)?'PRESERVE_CONFIRMED_ZERO':category==='CORROBORATED_MALE_PERSON'?'FC27_REFERENCE_WITH_PROVENANCE':'HOLD_PERSON_REVIEW',futscoutPotential:'EXISTING_PRESERVED_NOT_REPLACED_BY_EA_POTENTIAL',publicationAllowed:false}
 })
 const candidates=manifest.filter(r=>r.inclusion==='PREPARED_REQUIRES_APPROVAL'),deferred=manifest.filter(r=>r.category==='WOMEN_DEFERRED'),men=manifest.filter(r=>r.gender===0)
 const confirmed=men.filter(r=>r.category==='CORROBORATED_MALE_PERSON')
 const coverage:Record<string,object>={};for(const k of Object.keys(base[0])){const all=confirmed.map(r=>r.rawGame[k]);coverage[k]={denominator:confirmed.length,provided:all.filter(v=>v!==null&&v!==undefined).length,positive:all.filter(v=>typeof v==='number'&&v>0).length,zero:all.filter(v=>v===0).length,missing:all.filter(v=>v===null||v===undefined).length}}
 const summary={baseline:'OFFICIAL_1199_RETAINED',pending:{sha256:sha,players:rows.length,version:null,updatedAt:null,sourceClass:'LOCAL_SQUADS_PROVENANCE_AND_CHRONOLOGY_UNKNOWN',counts,fields,tableEquivalence,promotionAllowed:false,returnedMeaning:'NO_EARLIER_COMPATIBLE_OFFICIAL_HISTORY_AVAILABLE'},
  priority:{men:men.length,corroboratedMen:men.filter(r=>r.category==='CORROBORATED_MALE_PERSON').length,menIdentityReview:men.filter(r=>r.category==='MALE_PERSON_REVIEW').length,menExisting:men.filter(r=>r.playerId).length,menMissing:men.filter(r=>!r.playerId).length,preparedInclusions:candidates.length,womenDeferred:deferred.length,fictionalInBaseline:manifest.filter(r=>r.category==='FICTIONAL_GAME_ONLY').length,economicReferences:men.filter(r=>r.economicReference).length,photoReferences:men.filter(r=>r.photoReference).length},
  primaryCoverage:{realMaleCorroborated:confirmed.length,alreadyRegistered:confirmed.filter(r=>r.playerId).length,notRegistered:confirmed.filter(r=>!r.playerId).length,economicReferences:confirmed.filter(r=>r.economicReference).length,annualGameContracts:confirmed.filter(r=>Number(r.economicReference?.contractYear??r.rawGame.contractvaliduntil)>0).length,positiveGameClauses:confirmed.filter(r=>Number(r.economicReference?.clauseRaw??r.rawGame.releaseclause)>0).length,photoReferences:confirmed.filter(r=>r.photoReference).length,realStatistics:'EXISTING_NOT_REAUDITED',retiredInBaseline:confirmed.filter(r=>r.retiredConfirmed).length},
  preservedRetiredKnown:retired.size,outsideCurrentRoster:cat.filter(r=>r.externalId&&!before.has(r.externalId)).length,coverage,limitations:['No generic real statistics, photos or FutScout potential invented from raw EA fields','Generated status not inferred from ID ranges; uncorroborated identities retained','Current real club/status preserved, not inferred from roster removal','Official latest server version not queried'],databaseWrites:0,networkRequests:0}
 for(const [file,value]of [['summary.private.json',summary],['male-inclusion.private.json',candidates],['male-priority.private.json',manifest.filter(r=>r.priority)],['women-deferred.private.json',deferred],['pending-delta.private.json',deltas]] as const)await fs.writeFile(path.join(c.output,file),JSON.stringify(value,null,2))
 await fs.writeFile(path.join(c.output,'male-retained.private.json'),JSON.stringify(men.filter(r=>r.category==='MALE_PERSON_REVIEW').map(r=>({...r,reason:'NO_COMPATIBLE_PERSONAL_DATA_IN_REUSED_STATIC_CATALOGUE_RATINGS_OR_CAREER_EVIDENCE'})),null,2))
 if(c.trackingRoot&&c.baselineSha256){const snapshot=makeRosterSnapshot({scope:{edition:'FC27',kind:'SQUADS',platform:'pc64',population:'MEN',lineage:'official-main-pc64'},fileSha256:c.baselineSha256,rosterVersion:'1199',updatedAt:null,detectedAt:new Date().toISOString(),proof:{complete:true,parserValidated:true,expectedPlayers:men.length,errors:[]},players:trackCareerReaderPlayers(base.filter(r=>r.gender===0))})
  await trackSnapshot(c.trackingRoot,snapshot,'FC27',cat.filter(p=>p.externalId).map(p=>({eaId:p.externalId!,playerId:p.id,birthDate:p.dateOfBirth?.slice(0,10)??null})),{rosterMen:men.length,corroboratedReal:confirmed.length,registeredCorroborated:confirmed.filter(r=>r.playerId).length,pendingInclusions:candidates.length,identityReview:men.filter(r=>r.category==='MALE_PERSON_REVIEW').length,deferredWomen:deferred.length})}
 console.log(JSON.stringify({...summary,coverage:'152-field report saved privately'}))
}
main().catch(e=>{console.error(e instanceof Error?e.message:'FAILED');process.exitCode=1})
