import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
const raw={player:{id:100,birth:{date:'2000-01-01'}},statistics:[{team:{id:1,name:'Club'},league:{id:39,name:'League',season:2026},games:{appearences:2,minutes:180,rating:'7.25',position:'Goalkeeper'},goals:{total:0,assists:0,saves:7,conceded:1}}]}
const stat={id:'legacy',season:2026,apiTeamId:1,apiLeagueId:39,teamName:'Club',competitionName:'League',position:'Goalkeeper',appearances:2,minutes:180,goals:0,assists:0}
const input=[{id:'a',apiFootballId:100,dateOfBirth:new Date('2000-01-01'),realLifeStats:[stat]}]
const fixture=(prisma:object)=>loadCatalogModule<typeof import('../../../services/realStatisticsRead.server')>('services/realStatisticsRead.server.ts',{'server-only':{},'../lib/prisma':{prisma}})
test('shared reader batches identities and indexed pairs, filtering roster transport by provider IDs',async()=>{
 let playerReads=0,cacheReads=0
 const mod=fixture({player:{findMany:async(args:{where:{id:{in:string[]}}})=>{
  playerReads++;assert.equal(args.where.id.in.length,2)
  return [...input,{...input[0],id:'b',apiFootballId:200}]
 }},$queryRaw:async(args:{text:string;values:unknown[]})=>{
  cacheReads++;assert.match(args.text,/entry.value->'player'->>'id'=ANY/)
  assert.deepEqual(JSON.parse(JSON.stringify(args.values)),[1,2026,['100','200']])
  return[{players:[raw],fetchedAt:new Date('2026-12-23')}]
 }})
 const result=await mod.readPlayerRealStatistics(['a','b'])
 assert.equal(playerReads,1);assert.equal(cacheReads,1)
 assert.equal(result.get('a')![0].saves,7);assert.equal(result.get('a')![0].rating,7.25);assert.equal(result.get('b')![0].saves,undefined)
 await assert.rejects(()=>mod.readPlayerRealStatistics(Array.from({length:25},(_,i)=>String(i))),/BATCH_LIMIT/)
 assert.equal(playerReads,1)
})
test('birth mismatch blocks cache enhancements; a player with no stats remains available',async()=>{
 const mod=fixture({$queryRaw:async()=>[{players:[raw],fetchedAt:new Date('2026-12-23')}]})
 const result=await mod.projectPlayerRealStatistics([{...input[0],dateOfBirth:new Date('2001-01-01')},{id:'missing',realLifeStats:[]}])
 assert.equal(result.get('a')![0].saves,undefined);assert.equal(result.get('missing')!.length,0)
})
test('an unavailable optional cache preserves persisted statistics without provider retries',async()=>{
 let attempts=0;const mod=fixture({$queryRaw:async()=>{attempts++;throw Error('cache unavailable')}})
 const result=await mod.projectPlayerRealStatistics(input);assert.equal(result.get('a')![0].appearances,2);assert.equal(attempts,1)
})
test('pending reads coalesce, completed reads observe refreshed source data',async()=>{
 let reads=0,release:()=>void=()=>{};const barrier=new Promise<void>(resolve=>{release=resolve})
 const mod=fixture({$queryRaw:async()=>{reads++;await barrier;return[{players:[{...raw,statistics:[{...raw.statistics[0],goals:{...raw.statistics[0].goals,saves:reads===1?7:9}}]}],fetchedAt:new Date('2026-12-23')}]}})
 const first=mod.projectPlayerRealStatistics(input),second=mod.projectPlayerRealStatistics(input)
 await new Promise(resolve=>setImmediate(resolve));assert.equal(reads,1);release()
 const both=await Promise.all([first,second]);assert.equal(both[0].get('a')![0].saves,7);assert.equal(both[1].get('a')![0].saves,7)
 const refreshed=await mod.projectPlayerRealStatistics(input);assert.equal(reads,2);assert.equal(refreshed.get('a')![0].saves,9)
})

test('projections are shared across equivalent readers while source edits and rollback invalidate by content',async()=>{
 let goals=0
 const mod=fixture({$queryRaw:async()=>[{players:[raw],fetchedAt:new Date('2026-12-23')}]})
 const initial=await mod.projectPlayerRealStatistics(input)
 const same={...input[0],unusedClubName:'irrelevant'}
 const reused=await mod.projectPlayerRealStatistics([same])
 assert.equal(reused.get('a'),initial.get('a'));assert(Object.isFrozen(initial.get('a')))
 goals=1
 const changed=await mod.projectPlayerRealStatistics([{...input[0],realLifeStats:[{...stat,goals}]}])
 assert.equal(changed.get('a')![0].goals,1);assert.notEqual(changed.get('a'),initial.get('a'))
 const removed=await mod.projectPlayerRealStatistics([{...input[0],realLifeStats:[]}]);assert.equal(removed.get('a')!.length,0)
 const restored=await mod.projectPlayerRealStatistics(input);assert.equal(restored.get('a'),initial.get('a'))
})

test('exact serialized source digests remain distinct even when payload key order is semantically equal',async()=>{
 let reordered=false
 const mod=fixture({$queryRaw:async()=>[{players:[reordered?{statistics:raw.statistics,player:raw.player}:raw],fetchedAt:new Date('2026-12-23')}]})
 const first=(await mod.projectPlayerRealStatistics(input)).get('a')![0]
 reordered=true
 const next=(await mod.projectPlayerRealStatistics(input)).get('a')![0]
 assert.equal(next.saves,first.saves);assert.equal(next.rating,first.rating)
 assert.notEqual(next.aggregationKey,first.aggregationKey)
})
