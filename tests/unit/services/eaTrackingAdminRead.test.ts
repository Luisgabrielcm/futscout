import test from'node:test'
import assert from'node:assert/strict'
import{createEaTrackingAdminRead}from'../../../services/eaTrackingAdminRead'
test('unauthorized callers never touch the tracking repository or accept a filesystem path from the URL',async()=>{
 let reads=0;const get=createEaTrackingAdminRead({authorize:async()=>null,read:async()=>{reads++;return{secret:true}}}),r=await get(new Request('https://futscout.invalid/admin/api/ea-updates?path=C:/private'));assert.equal(r.status,401);assert.equal(reads,0)
})
test('authorized reads are no-store and repository failures expose neither paths nor credentials',async()=>{
 const get=createEaTrackingAdminRead({authorize:async()=>({owner:true}),read:async()=>({writeEnabled:false})}),r=await get(new Request('https://futscout.invalid/admin/api/ea-updates'));assert.equal(r.status,200);assert.match(r.headers.get('cache-control')!,/no-store/)
 const bad=createEaTrackingAdminRead({authorize:async()=>true,read:async()=>{throw Error('postgresql://secret@private/path')}}),failed=await bad(new Request('https://futscout.invalid/admin/api/ea-updates'));assert.equal(failed.status,503);assert(!JSON.stringify(await failed.json()).includes('secret'))
})
