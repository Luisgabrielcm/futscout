import assert from 'node:assert/strict'
import {test} from 'node:test'
import {nativeClubSquadSetup,type NativeLineupIndex} from '../../../lib/squadNativeLineup'
import {squadNeedsReplacementConfirmation,updateSquad,squadSlots,fitsSquadPosition,suggestSquad,preferredSquadRole,parseSquads,type Squad,type SquadPlayer} from '../../../lib/squadBuilder'
import type {SelectedEaCatalog} from '../../../lib/selectedEaCatalog.server'
const codes=[0,3,4,6,7,9,13,15,23,25,27],hash='a'.repeat(64)
const roster=codes.map((_,i)=>({id:'internal-'+i,externalId:String(100+i),slug:'player-'+i,nativeIdentityVerified:true}))
const selection={edition:'FC27',version:'1202',sourceSha256:hash,players:Object.fromEntries(roster.map(r=>[r.externalId,{playerId:r.id,available:true,position:r.externalId==='100'?'GOL':'ATA',club:{eaId:'73'}}]))} as unknown as SelectedEaCatalog
const index:NativeLineupIndex={version:'1202',sourceSha256:hash,clubs:{'73':codes.map((p,i)=>[100+i,p])}}
const blank=():Squad=>({id:'test',name:'Test',context:'GAME',formation:'4-3-3',players:[],lineup:{}})
const positions=['GOL','LD','ZAG','ZAG','LE','VOL','MC','MC','PD','ATA','PE']
const candidates:SquadPlayer[]=roster.map((r,i)=>({slug:r.slug,position:positions[i],baseOverall:80}))
test('native team positions map eleven unique EA identities and keep right/left orientation',()=>{
 const setup=nativeClubSquadSetup(roster,selection,index);assert(setup);assert.equal(setup.source.kind,'NATIVE');assert.equal(setup.lineup['2-0'],'player-4');assert.equal(setup.lineup['2-3'],'player-1')
 const result=updateSquad(blank(),{type:'club',club:{slug:'club',name:'Club'},players:roster.map(r=>r.slug),replace:true,setup,candidates});assert.equal(Object.keys(result.lineup).length,11);assert.deepEqual(parseSquads([result])[0].lineupSource,setup.source)
})
test('stale, partial, conflicting and unsupported native evidence never becomes a native lineup',()=>{
 assert.equal(nativeClubSquadSetup(roster,{...selection,version:'1203'},index),null);assert.equal(nativeClubSquadSetup(roster,selection,{...index,sourceSha256:'b'.repeat(64)}),null)
 assert.equal(nativeClubSquadSetup([{...roster[0],nativeIdentityVerified:false},...roster.slice(1)],selection,index),null);assert.equal(nativeClubSquadSetup(roster.slice(1),selection,index),null);assert.equal(nativeClubSquadSetup([{...roster[0],id:'other'},...roster.slice(1)],selection,index),null)
 assert.equal(nativeClubSquadSetup(roster,selection,{...index,clubs:{'73':index.clubs['73'].map((r,i)=>i===1?[r[0],1]:r)}}),null)
})
test('suggestions fill only registered primary or secondary positions, without fabricating missing keepers',()=>{
 const result=suggestSquad({...blank(),players:candidates.map(p=>p.slug)},candidates);assert.equal(Object.keys(result.lineup).length,11);assert.equal(result.lineupSource?.kind,'SUGGESTED')
 const bySlug=new Map(candidates.map(p=>[p.slug,p]));for(const slot of squadSlots(result.formation).flat())assert(fitsSquadPosition(bySlug.get(result.lineup[slot.id])!,slot.position))
 const noKeeper=candidates.filter(p=>p.position!=='GOL');const partial=suggestSquad({...blank(),players:noKeeper.map(p=>p.slug)},noKeeper);assert.equal(Object.keys(partial.lineup).length,10)
})
test('club import automatically suggests a team while append preserves manual assignments and planning',()=>{
 const first=updateSquad(blank(),{type:'club',club:{slug:'club',name:'Club'},players:candidates.map(p=>p.slug),replace:true,candidates});assert.equal(Object.keys(first.lineup).length,11)
 const manual=updateSquad(first,{type:'assign',slug:'player-0',slot:'0-0'});const appended=updateSquad(manual,{type:'club',club:{slug:'club',name:'Club'},players:candidates.map(p=>p.slug),replace:false,candidates});assert.equal(appended.lineup['0-0'],'player-0');assert.equal(appended.lineupSource?.kind,'CUSTOM')
 const native=nativeClubSquadSetup(roster,selection,index)!;const imported=updateSquad(first,{type:'club',club:{slug:'club',name:'Club'},players:candidates.map(p=>p.slug),replace:true,setup:native,candidates});assert.equal(updateSquad(imported,{type:'assign',slug:'player-0'}).lineupSource?.kind,'CUSTOM')
})
test('preferred roles retain native ++ and reserves can plan roles without manufacturing specialization',()=>{
 const player={...candidates[0],fcIq:{status:'SPECIALIZED' as const,unresolved:[],roles:[{code:2,position:'GOL',name:'Goleiro-líbero',familiarity:'++' as const,assignedFocus:null,evidence:'NATIVE_ROSTER_CODE' as const,rosterVersion:'1202'}]}}
 assert.equal(preferredSquadRole(player,'GOL'),2);const result=updateSquad({...blank(),players:[player.slug]},{type:'role',slug:player.slug,code:1});assert.equal(result.roles?.[player.slug].code,1);assert.deepEqual(result.lineup,{})
})

test('replacement protects populated or edited scenarios but not a new empty squad',()=>{
 assert.equal(squadNeedsReplacementConfirmation(blank()),false)
 for(const edit of [{players:['known']},{lineup:{'0-0':'known'}},{formation:'4-4-2'},{roles:{known:{code:1}}},{plans:{known:{kind:'SELL'}}}])assert(squadNeedsReplacementConfirmation({...blank(),...edit} as Squad))
})
test('position choices include primary and both secondary representations, never a wrong position',()=>{
 const choices=[{slug:'primary',position:'LD'},{slug:'single',position:'MC',secondaryPosition:'LD'},{slug:'multiple',position:'ZAG',secondaryPositions:['LD','LE']},{slug:'wrong',position:'ATA'}]
 assert.deepEqual(choices.filter(p=>fitsSquadPosition(p,'LD')).map(p=>p.slug),['primary','single','multiple'])
})
test('replacement imports the entire new club without preserving the previous starters or transfer plans',()=>{
 const old={...blank(),players:['old'],lineup:{'0-0':'old'},plans:{old:{kind:'SELL',fee:null,wage:null}}} as Squad
 const imported=updateSquad(old,{type:'club',club:{slug:'new',name:'New'},players:candidates.map(p=>p.slug),replace:true,candidates})
 assert.equal(imported.players.includes('old'),false);assert.equal(Object.values(imported.lineup).includes('old'),false);assert.equal(Object.keys(imported.lineup).length,11);assert.equal(imported.plans?.old,undefined)
})
