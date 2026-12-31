import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {audienceInput} from '../../../lib/accounts/analytics'
import {metricWindow} from '../../../lib/accounts/analytics.server'
import {accountEntitlements} from '../../../lib/accounts/entitlements'
test('measurement whitelist excludes private routes, query strings and arbitrary identifiers',()=>{
 const event={id:randomUUID(),type:'page_view',path:'/pt/jogadores',context:'GAME',activeMs:0}
 assert.ok(audienceInput(event));assert.equal(audienceInput({...event,path:'/pt/conta'}),null);assert.equal(audienceInput({...event,path:'/pt/jogadores?q=name'}),null);assert.equal(audienceInput({...event,activeMs:30001}),null);assert.equal(audienceInput({...event,type:'raw_user_email'}),null)
 assert.equal(audienceInput({...event,email:'private@example.invalid'})?.path,event.path)
 assert.equal(JSON.stringify(audienceInput({...event,email:'private@example.invalid'})).includes('private@'),false)
})
test('admin metric ranges and dimensions are bounded and validated',()=>{
 const now=new Date('2026-12-31T00:00:00Z');assert.equal(metricWindow(new URLSearchParams(),now).end.toISOString(),now.toISOString())
 assert.throws(()=>metricWindow(new URLSearchParams({from:'2020-01-01'}),now));assert.throws(()=>metricWindow(new URLSearchParams({country:'Brazil'}),now));assert.throws(()=>metricWindow(new URLSearchParams({to:'2027-01-01'}),now))
})
test('administrative role never enables a paid plan or paid AI',()=>{
 assert.deepEqual(accountEntitlements({role:'ADMIN',plan:'FREE'}),{plan:'FREE',isAdmin:true,canPersistWorkspace:true,canUsePaidAi:false,canSubscribe:false})
 assert.equal(accountEntitlements({role:'USER',plan:'PREMIUM'}).canUsePaidAi,false)
})
