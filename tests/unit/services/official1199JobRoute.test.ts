import test from "node:test"
import assert from "node:assert/strict"
import * as crypto from "node:crypto"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
test("1199 job is unreachable on public host, HTTP, disabled configuration and invalid bearer",async()=>{
 let calls=0
 const env:Record<string,string|undefined>={FUTSCOUT_1199_JOB_ENABLED:"1",FUTSCOUT_1199_JOB_KEY:"a".repeat(64),VERCEL_URL:"private-example.vercel.app"}
 const route=loadCatalogModule<typeof import("../../../app/admin/api/official1199/route")>("app/admin/api/official1199/route.ts",{
  "node:crypto":crypto,"../../../../services/official1199Job.server":{official1199Job:async()=>{calls++;return{root:"approved"}}},
 },{process:{env},URL,Response,Request})
 for(const [url,token] of [
  ["https://futscout.vercel.app/admin/api/official1199?batch=1","Bearer "+"a".repeat(64)],
  ["https://private-example.vercel.app/admin/api/official1199?batch=1","Bearer wrong"],
  ["http://private-example.vercel.app/admin/api/official1199?batch=1","Bearer "+"a".repeat(64)],
 ]){
  const response=await route.GET(new Request(url,{headers:{authorization:token}}));assert.equal(response.status,404)
 }
 assert.equal(calls,0)
 env.FUTSCOUT_1199_JOB_ENABLED="0"
 assert.equal((await route.GET(new Request("https://private-example.vercel.app/admin/api/official1199?batch=1",{headers:{authorization:"Bearer "+"a".repeat(64)}}))).status,404)
 assert.equal(calls,0)
 env.FUTSCOUT_1199_JOB_ENABLED="1"
 assert.equal((await route.GET(new Request("https://private-example.vercel.app/admin/api/official1199?batch=1",{headers:{authorization:"Bearer "+"a".repeat(64)}}))).status,200)
 assert.equal(calls,1)
})
