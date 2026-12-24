import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
const raw={player:{id:100,birth:{date:'2000-01-01'}},statistics:[{team:{id:1,name:'Club'},league:{id:39,name:'League',season:2026},games:{appearences:2,minutes:180,rating:'7.25',position:'Goalkeeper'},goals:{total:0,assists:0,saves:7,conceded:1}}]}
const stat={id:'legacy',season:2026,apiTeamId:1,apiLeagueId:39,teamName:'Club',competitionName:'League',position:'Goalkeeper',appearances:2,minutes:180,goals:0,assists:0}
test('shared statistical reader batches identities and indexed cache keys, never consulting the provider',async()=>{
 let playerReads=0,cacheReads=0
 const mod=loadCatalogModule<typeof import('../../../services/realStatisticsRead.server')>('services/realStatisticsRead.server.ts',{'server-only':{},'../lib/prisma':{prisma:{player:{findMany:async(args:{where:{id:{in:string[]}}})=>{playerReads++;assert.equal(args.where.id.in.length,2);return [{id:'a',apiFootballId:100,dateOfBirth:new Date('2000-01-01'),realLifeStats:[stat]},{id:'b',apiFootballId:200,dateOfBirth:new Date('2000-01-01'),realLifeStats:[{...stat,id:'other'}]}]}},apiFootballTeamRosterCache:{findMany:async(args:{where:{OR:unknown[]}})=>{cacheReads++;assert.equal(args.where.OR.length,1);return[{players:[raw],fetchedAt:new Date('2026-12-23')}]} }}}})
 const result=await mod.readPlayerRealStatistics(['a','b']);assert.equal(playerReads,1);assert.equal(cacheReads,1);assert.equal(result.get('a')![0].saves,7);assert.equal(result.get('a')![0].rating,7.25);assert.equal(result.get('b')![0].saves,undefined)
 await assert.rejects(()=>mod.readPlayerRealStatistics(Array.from({length:25},(_,i)=>String(i))),/BATCH_LIMIT/)
 assert.equal(playerReads,1)
})
test('birth mismatch blocks cached enhancements and missing statistics do not block the player',async()=>{
 const mod=loadCatalogModule<typeof import('../../../services/realStatisticsRead.server')>('services/realStatisticsRead.server.ts',{'server-only':{},'../lib/prisma':{prisma:{apiFootballTeamRosterCache:{findMany:async()=>[{players:[raw],fetchedAt:new Date('2026-12-23')}]}}}})
 const result=await mod.projectPlayerRealStatistics([{id:'a',apiFootballId:100,dateOfBirth:new Date('2001-01-01'),realLifeStats:[stat]},{id:'missing',realLifeStats:[]}]);assert.equal(result.get('a')![0].saves,undefined);assert.equal(result.get('missing')!.length,0)
})

test('an unavailable optional cache preserves the persisted statistical view without provider retries',async()=>{
 let attempts=0;const mod=loadCatalogModule<typeof import('../../../services/realStatisticsRead.server')>('services/realStatisticsRead.server.ts',{'server-only':{},'../lib/prisma':{prisma:{apiFootballTeamRosterCache:{findMany:async()=>{attempts++;throw Error('cache unavailable')}}}}})
 const rows=await mod.projectPlayerRealStatistics([{id:'a',apiFootballId:100,dateOfBirth:new Date('2000-01-01'),realLifeStats:[stat]}]);assert.equal(rows.get('a')![0].appearances,2);assert.equal(attempts,1)
})
