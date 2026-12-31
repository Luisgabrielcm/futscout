import {test} from 'node:test'
import assert from 'node:assert/strict'
import {observedCohorts,observedFunnel} from '../../../lib/accounts/activitySummary'
test('session funnels preserve order and never count a collection before a favorite',()=>{
 const event=(sessionId:string,type:string,path='/pt/jogadores/haaland')=>({sessionId,type,path,accountId:null,at:new Date()})
 const result=observedFunnel([event('a','page_view'),event('a','favorite_add'),event('a','list_save'),event('b','list_save'),event('b','page_view','/pt'),event('b','favorite_add')]);assert.deepEqual(result.map(x=>x.sessions),[2,1,1,1]);assert.equal(result[0].fromPrevious,null);assert.equal(result[1].fromPrevious,0.5)
})
test('cohorts distinguish immature windows from observed absence and deduplicate account activity',()=>{
 const createdAt=new Date('2026-12-01T00:00:00Z'),users=[{id:'a',createdAt},{id:'b',createdAt}],event={sessionId:'one',accountId:'a',type:'page_view',path:'/pt',at:new Date('2026-12-02T12:00:00Z')}
 const [result]=observedCohorts(users,[event,event],new Date('2026-12-04T00:00:00Z'));assert.equal(result.registered,2);assert.deepEqual(result.retention[0],{day:1,eligible:2,active:1,rate:0.5});assert.equal(result.retention[1].rate,null)
})
