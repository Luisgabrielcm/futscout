import test from 'node:test'
import assert from 'node:assert/strict'
import { makeRosterSnapshot, compareRosterSnapshots, prepareRosterIntegration, trackingHash, type TrackedPlayer } from '../../../lib/eaRosterTracking'
import { trackCareerReaderPlayers } from '../../../services/eaRosterTrackingAdapters'
const player=(id:string,overall=70):TrackedPlayer=>({eaId:id,birthDate:'2000-01-02',gender:'0',fields:{overall,attributes:{pace:75},salary:{raw:0,currency:null},contract:{year:2030}}})
const snap=(players:TrackedPlayer[],n=0,patch:Record<string,unknown>={})=>makeRosterSnapshot({scope:{edition:'FC27',kind:'SQUADS',platform:'pc64',population:'MEN',lineage:'official'},fileSha256:trackingHash(players),rosterVersion:null,updatedAt:null,detectedAt:new Date(Date.UTC(2026,11,4,12,n)).toISOString(),proof:{complete:true,expectedPlayers:players.length,parserValidated:true,errors:[]},players,...patch})
test('complete same-lineage snapshots classify additions removals updates returns unchanged and conflicts',()=>{
 const a=snap([player('1'),player('2')]),b=snap([player('1',71),player('3')],1),first=compareRosterSnapshots(null,a),delta=compareRosterSnapshots(a,b,first.nextHistory)
 assert.equal(delta.counts.UPDATED,1);assert.equal(delta.counts.REMOVED,1);assert.equal(delta.counts.ADDED,1);assert.equal(delta.changedFields.overall,2)
 const c=snap([player('1',71),player('2'),{...player('3'),birthDate:'2001-02-03'}],2),next=compareRosterSnapshots(b,c,delta.nextHistory)
 assert.equal(next.counts.RETURNED,1);assert.equal(next.counts.UNCHANGED,1);assert.equal(next.counts.CONFLICT,1)
 assert.equal(next.nextHistory.anchors['3'].birthDate,'2000-01-02')
})
test('partial, failed and inconsistent counts cannot create removals',()=>{
 const a=snap([player('1'),player('2')])
 for(const proof of[{complete:false,expectedPlayers:2,parserValidated:true,errors:[]},{complete:true,expectedPlayers:2,parserValidated:true,errors:[]},{complete:true,expectedPlayers:1,parserValidated:false,errors:[]},{complete:true,expectedPlayers:1,parserValidated:true,errors:['TRUNCATED_FILE']}]){
  const result=compareRosterSnapshots(a,snap([player('1')],1,{proof}));assert.equal(result.accepted,false);assert.equal(result.changes.length,0);assert.equal(result.counts.REMOVED,0)
 }
})
test('editions, source kinds, populations, platforms and career lineages never mix',()=>{
 const a=snap([player('1')]);for(const scope of[{...a.scope,edition:'FC28'},{...a.scope,kind:'STATIC_DATABASE' as const},{...a.scope,population:'WOMEN'},{...a.scope,platform:'ps5'},{...a.scope,lineage:'different-career'}])assert.equal(compareRosterSnapshots(a,snap([player('2')],1,{scope})).accepted,false)
 assert.equal(compareRosterSnapshots(null,snap([player('2')],1,{scope:{...a.scope,edition:'FC28'}})).counts.ADDED,1)
})
test('duplicates invalid identity invalid money and market fields are rejected',()=>{
 assert.throws(()=>snap([player('1'),player('1')]),/DUPLICATE/)
 for(const p of[{...player('1'),birthDate:'2000-02-31'},{...player('1'),fields:{overall:NaN}},{...player('1'),fields:{marketValue:100}}] as TrackedPlayer[])assert.throws(()=>snap([p]))
})
test('a lost optional field is reported unavailable without erasing a known attribute or zero-clause semantics',()=>{
 const a=snap([player('1')]),p=player('1');delete p.fields.attributes;p.fields.salary=null
 const d=compareRosterSnapshots(a,snap([p],1));assert.equal(d.counts.UNCHANGED,1);assert(d.changes[0].unavailableFields.includes('attributes.pace'));assert(d.changes[0].unavailableFields.includes('salary.raw'))
})
test('out-of-order source dates and abnormal roster drops require review',()=>{
 const a=snap(Array.from({length:100},(_,i)=>player(String(i+1))),0,{updatedAt:'2026-12-03'})
 assert.equal(compareRosterSnapshots(a,snap([player('1')],1)).accepted,false)
 assert.equal(compareRosterSnapshots(a,snap(a.players,1,{updatedAt:'2026-12-02'})).accepted,false)
})
test('preparation never enables writes, deletion, Real updates or markets and retains source scope',()=>{
 const a=snap([player('1')]),b=snap([player('2')],1),d=compareRosterSnapshots(a,b),plan=prepareRosterIntegration(b,d,[{eaId:'1',playerId:'existing',birthDate:'2000-01-02'}],'FC27')
 assert(plan.some(p=>p.kind==='PREPARE_EXISTING_EA_IMPORT'));assert(plan.every(p=>!p.databaseWriteAllowed&&!p.deleteAllowed&&!p.realUpdatesAllowed&&!p.marketValueUpdatesAllowed))
 const staticDb=snap([player('1')],1,{scope:{...a.scope,kind:'STATIC_DATABASE'}}),staticPlan=prepareRosterIntegration(staticDb,compareRosterSnapshots(null,staticDb),[],'FC27')
 assert.equal(staticPlan[0].availabilityScope,'NO_PLAYABLE_AVAILABILITY_PROOF')
})
test('the reader-export adapter keeps raw roles/traits, null units, zeros and the existing EA date convention',()=>{
 const [p]=trackCareerReaderPlayers([{playerid:123,birthDate:'2000-01-02',gender:0,wage:0,releaseclause:0,contractvaliduntil:2030,overallrating:80,preferredposition1:0,preferredposition2:10,trait1:4,role1:9,role1plus:1}])
 assert.equal(p.eaId,'123');assert.deepEqual(p.fields.salary,{raw:0,currency:null,period:null,zeroMeaning:'UNKNOWN'});assert.deepEqual(p.fields.positions,[0,10]);assert(p.fields.roles);assert(p.fields.playStyles)
})
