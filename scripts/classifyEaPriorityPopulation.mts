// Reclassifies existing exports only. No decoder, dotenv, database, provider or writer.
import fs from 'node:fs/promises'
import path from 'node:path'
import {classifyEaPriority,type PriorityEvidence,type PriorityCategory}from'../lib/eaPriorityPopulation'
import {trackingHash}from'../lib/eaRosterTracking'
type Row=Record<string,unknown>
type ClassifiedRow={eaId:string;name:string;overall:number;birthDate:string;playerId:string|null;category:PriorityCategory;eligible:boolean;reason:string;evidence:PriorityEvidence;memberships:{id:number;name:string;leagues:{id:unknown;name:unknown}[]}[];availabilityScope:string;activityAsOf:string;licensingStatus:string;careerWageAvailable:boolean;contractAvailable:boolean;clausePositive:boolean;photoReferenceAvailable:boolean;rawGame:Row;inclusion:string;publicationAllowed:false}
const read=async(file:string)=>JSON.parse(await fs.readFile(file,'utf8'))
async function main(){
 const root=path.resolve('audit/output/fc27-priority-correction-20261204/final-population');await fs.mkdir(root,{recursive:true})
 const c=await read('audit/output/ea-male-roster-final-20261204/config.private.json'),tables=await read(c.baselineTables) as {name:string;records:Row[]}[],get=(n:string)=>tables.find(t=>t.name===n)!.records
 const players=get('players'),teams=new Map(get('teams').map(r=>[Number(r.teamid),r])),leagues=new Map(get('leagues').map(r=>[Number(r.leagueid),r])),links=get('teamplayerlinks'),leagueLinks=get('leagueteamlinks')
 const old=await read('audit/output/ea-male-roster-final-20261204/male-priority.private.json') as Row[],oldById=new Map(old.map(r=>[String(r.eaId),r]))
 const catalog=(await read(c.catalogue)).catalog as Row[],local=new Map(catalog.map(r=>[String(r.externalId),r]))
 const prior=await read(c.priorIdentityManifest) as Row[],real=new Map(prior.filter(r=>r.context==='REAL').map(r=>[String(r.eaId),r]))
 const birthExceptions=new Map<string,Row>();for(const p of prior){const e=(p.identity as Row|undefined)?.birthException as Row|undefined;if(e)birthExceptions.set(String(p.eaId),e)}
 const fictitious=new Set(prior.filter(r=>r.identityClass==='FICTIONAL_GAME_PLAYER').map(r=>String(r.eaId)))
 const simulationCsv=await fs.readFile('audit/output/fc27-economic-preparation/ea-personal-policy-v1/retained-game-only-276.private.csv','utf8')
 const simulationOnly=new Set([...simulationCsv.matchAll(/^"[^"]*","(\d+)",/gm)].map(m=>m[1]))
 if(simulationOnly.size!==276)throw Error('EXISTING_SIMULATION_MANIFEST_INCOMPLETE')
 const proof='C:/Users/Antonio/Documents/FC27-Economia-A-proof/career-reader-output/'
 const career=new Map((await read(c.economicPlayers) as Row[]).map(r=>[String(r.playerid),r]))
 const generated=new Set((await read(proof+'save-decoded/tables/career_youthplayers.json') as Row[]).map(r=>String(r.playerid)))
 const teamNations=new Map((await read(proof+'raw-tables/teamnationlinks.json') as Row[]).map(r=>[Number(r.teamid),Number(r.nationid)]))
 const member=new Map<string,number[]>();for(const r of links){const id=String(r.playerid);member.set(id,[...(member.get(id)??[]),Number(r.teamid)])}
 const teamLeagues=new Map<number,Row[]>();for(const r of leagueLinks){const l=leagues.get(Number(r.leagueid));if(l)teamLeagues.set(Number(r.teamid),[...(teamLeagues.get(Number(r.teamid))??[]),l])}
 const classicLeagues=new Set([2255,2260,2261,2262,2263]),specialLeagues=new Set([111,383,2000,2028,2092,2240])
 const freeContainers=new Set([111592,131368]),marketingTeams=new Set([132727,132728,132729,132730]),genericKeepers=new Set(['70846','70847'])
 const rows:ClassifiedRow[]=[]
 for(const raw of players.filter(p=>p.gender===0)){
  const id=String(raw.playerid),p=oldById.get(id);if(!p)throw Error('MALE_MANIFEST_ID_MISSING')
  const canonical=local.get(id),state=real.get(id),ids=member.get(id)??[],birth=String(p.birthDate),exception=birthExceptions.get(id)
  const personalConflict=!!canonical?.dateOfBirth&&String(canonical.dateOfBirth).slice(0,10)!==birth&&!(exception&&exception.canonicalBirthDate===String(canonical.dateOfBirth).slice(0,10)&&exception.saveBirthDate===birth&&/^[a-f0-9]{64}$/.test(String(exception.evidenceRef)))
  const memberships=ids.map(teamId=>({id:teamId,name:String(teams.get(teamId)?.teamname??''),leagues:teamLeagues.get(teamId)??[]}))
  const ordinary=memberships.filter(t=>!freeContainers.has(t.id)&&!marketingTeams.has(t.id)&&t.leagues.some(l=>l.iswomencompetition===0&&l.isinternationalleague===0&&!classicLeagues.has(Number(l.leagueid))&&!specialLeagues.has(Number(l.leagueid))&&Number(l.leagueid)!==382))
  const national=memberships.some(t=>t.leagues.some(l=>l.iswomencompetition===0&&l.isinternationalleague===1))
  // A Brazilian continental-club record can be a licensing placeholder. Matching
  // the same EA record in another file alone does not establish a real person.
  const brazilLicensingRisk=ordinary.some(t=>teamNations.get(t.id)===54&&t.leagues.every(l=>[1003,1014].includes(Number(l.leagueid))))&&!canonical?.apiFootballId
  const evidence:PriorityEvidence={eaId:id,gender:'0',personCompatible:p.category==='CORROBORATED_MALE_PERSON',personalConflict,
   retiredConfirmed:state?.professionalStatus==='CONFIRMED_RETIRED',freeAgentConfirmed:state?.professionalStatus==='REAL_FREE_AGENT',activeProfessionalConfirmed:state?.professionalStatus==='REAL_WITH_CLUB_AT_SNAPSHOT',fictionalConfirmed:fictitious.has(id),generatedConfirmed:generated.has(id),
   simulationGameOnlyConfirmed:simulationOnly.has(id),genericConfirmed:genericKeepers.has(id)&&memberships.some(t=>[131524,131527].includes(t.id))&&p.name==='Rush Goalkeeper',legendConfirmed:false,
   ordinaryClub:ordinary.length>0,nationalTeam:national,classic:memberships.some(t=>t.leagues.some(l=>classicLeagues.has(Number(l.leagueid)))),specialTeam:memberships.some(t=>marketingTeams.has(t.id)||t.leagues.some(l=>specialLeagues.has(Number(l.leagueid)))),freeAgentContainer:ids.some(id=>freeContainers.has(id)),careerPresent:career.has(id),licensingPersonReview:brazilLicensingRisk}
  const decision=classifyEaPriority(evidence)
  rows.push({eaId:id,name:String(p.name??''),overall:Number(raw.overallrating),birthDate:birth,playerId:typeof p.playerId==='string'?p.playerId:null,...decision,evidence,
   memberships:memberships.map(t=>({id:t.id,name:t.name,leagues:t.leagues.map(l=>({id:l.leagueid,name:l.leaguename}))})),
   availabilityScope:'EXACT_BASELINE_1199_NORMAL_ROSTER_MEMBERSHIP_OR_VALIDATED_CAREER_CONTEXT',activityAsOf:'EXISTING_ROSTER_AND_PROFESSIONAL_EVIDENCE_NOT_LIVE_REVERIFIED',licensingStatus:'NOT_INFERRED_FROM_ABSENT_CLUB',
   careerWageAvailable:!!p.economicReference,contractAvailable:Number((p.economicReference as Row|undefined)?.contractYear??raw.contractvaliduntil)>0,clausePositive:Number((p.economicReference as Row|undefined)?.clauseRaw??raw.releaseclause)>0,photoReferenceAvailable:!!p.photoReference,
   rawGame:raw,inclusion:!p.playerId&&decision.eligible?'PREPARED_ELIGIBLE_NO_WRITE':p.playerId?'EXISTING_PRESERVED':'NOT_ELIGIBLE',publicationAllowed:false})
 }
 rows.sort((a,b)=>b.overall-a.overall||String(a.name).localeCompare(String(b.name),'pt-BR'))
 const eligible=rows.filter(r=>r.eligible),newEligible=eligible.filter(r=>!r.playerId),byCategory=Object.fromEntries([...new Set(rows.map(r=>r.category))].sort().map(k=>[k,rows.filter(r=>r.category===k).length]))
 const newCategories=Object.fromEntries([...new Set(rows.filter(r=>!r.playerId).map(r=>r.category))].sort().map(k=>[k,rows.filter(r=>!r.playerId&&r.category===k).length]))
 const summary={version:2,baseline:'FC27_OFFICIAL_1199_NOT_PROOF_OF_LATEST_SERVER_VERSION',men:rows.length,eligible:eligible.length,registered:eligible.filter(r=>r.playerId).length,newEligible:newEligible.length,coveragePercent:eligible.filter(r=>r.playerId).length/eligible.length*100,outsidePriority:rows.length-eligible.length,byCategory,newCategories,
  womenDeferred:players.filter(r=>r.gender===1).length,sourceTypeLimits:['isretiring=0 does not prove activity','icontrait is a PlayStyle field, not an Icon-person flag','No explicit universal Legend/Icon player type in these exports; Classic remains a separate category','NG-FA is not proof of real free agency or non-licensing','Brazil licensing placeholders held as UNKNOWN, not declared fictitious'],
  coverage:{sourceOverall:eligible.filter(r=>Number.isFinite(r.overall)).length,careerWageAvailable:eligible.filter(r=>r.careerWageAvailable).length,annualContracts:eligible.filter(r=>r.contractAvailable).length,positiveClauses:eligible.filter(r=>r.clausePositive).length,photoReferences:eligible.filter(r=>r.photoReferenceAvailable).length,newGoalkeepers:newEligible.filter(r=>r.rawGame.preferredposition1===0).length},
  databaseWrites:0,networkRequests:0}
 const artifacts=[['classification.private.json',rows],['eligible-ovr-desc.private.json',eligible],['new-eligible.private.json',newEligible],['summary.private.json',summary]] as const
 for(const[file,value]of artifacts)await fs.writeFile(path.join(root,file),JSON.stringify(value,null,2))
 await fs.writeFile(path.join(root,'receipt.private.json'),JSON.stringify({summaryHash:trackingHash(summary),classificationHash:trackingHash(rows),sourceManifest:'ea-male-roster-final-20261204',databaseWrites:0},null,2))
 console.log(JSON.stringify(summary))
}
main().catch(e=>{console.error(e instanceof Error?e.message:'CLASSIFICATION_FAILED');process.exitCode=1})
