import test from 'node:test'
import assert from 'node:assert/strict'
import {buildEaGameProjection,selectEaGameContext} from '../../../lib/eaGameProjection'
import {makeRosterSnapshot,trackingHash,compareRosterSnapshots,prepareRosterIntegration} from '../../../lib/eaRosterTracking'
const snapshot=(day:number)=>makeRosterSnapshot({scope:{edition:'FC27',kind:'SQUADS',platform:'pc64',population:'MEN',lineage:'test'},fileSha256:trackingHash(day),rosterVersion:String(day),updatedAt:`2026-11-0${day}`,detectedAt:`2026-12-04T18:00:0${day}.000Z`,proof:{complete:true,expectedPlayers:1,parserValidated:true,errors:[]},players:[{eaId:'1',birthDate:'2000-01-01',gender:'0',fields:{overall:70+day,potential:90,attributes:{pace:80},salary:{raw:100},contract:{year:2030},clause:{raw:200}}}]})
test('Game state preserves source potential separately and cannot overwrite protected base or Real',()=>{
 const s=snapshot(1),game=buildEaGameProjection(s,null,['1']),base=Object.freeze({marketGame:1,marketReal:2,salary:3,potential:4,realClub:'X'})
 assert.equal(game.players[0].fields.eaPotential,90);assert(!('potential'in game.players[0].fields));assert(!('salary'in game.players[0].fields));assert(!('contract'in game.players[0].fields));assert(!('clause'in game.players[0].fields))
 assert.equal(selectEaGameContext(base,game,'1','REAL').game,null);assert.equal(selectEaGameContext(base,game,'1','GAME').base,base);assert.equal(base.potential,4)
})
test('a full but unordered snapshot cannot become the next Game state',()=>{
 const a=snapshot(1),b=makeRosterSnapshot({...snapshot(2),updatedAt:null});assert.throws(()=>buildEaGameProjection(b,a,['1']),/CHRONOLOGICAL/)
 const partial=makeRosterSnapshot({...snapshot(2),proof:{...a.proof,complete:false}});assert.throws(()=>buildEaGameProjection(partial,a,['1']),/COMPLETE/)
})
test('women remain archived but never become priority imports or Game patches',()=>{
 const a=snapshot(1),woman=makeRosterSnapshot({...a,players:[{...a.players[0],gender:'1'}]})
 const plan=prepareRosterIntegration(woman,compareRosterSnapshots(null,woman),[],'FC27');assert.equal(plan[0].priority,'WOMEN_DEFERRED');assert.equal(plan[0].kind,'HOLD')
 assert.throws(()=>buildEaGameProjection(woman,null,['1']),/MALE_IDENTITY/);assert.equal(woman.players.length,1)
})
test('UNCHANGED players do not produce a Game field rewrite',()=>{
 const a=snapshot(1);assert.equal(buildEaGameProjection(a,a,['1']).players.length,0)
})
