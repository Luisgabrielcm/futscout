import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
export function retentionOperation(runId){
 if(!/^[0-9]{1,30}$/.test(runId))throw Error('RETENTION_RUN_REQUIRED')
 const bytes=createHash('sha256').update('futscout-account-retention-v1:'+runId).digest().subarray(0,16);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128
 const h=bytes.toString('hex');return`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`
}
export async function executeRetention({origin,secret,operationId,fetcher=fetch}){
 const url=new URL(origin)
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!secret||secret.length<32||!/^[a-f0-9-]{36}$/.test(operationId))throw Error('RETENTION_CONFIGURATION_REJECTED')
 const base=url.origin+'/api/account/maintenance',headers={authorization:'Bearer '+secret},observe=async()=>{
  const response=await fetcher(base+'?operationId='+operationId,{headers,cache:'no-store',signal:AbortSignal.timeout(20000)})
  if(response.status===404)return null
  if(!response.ok)throw Error('RETENTION_OBSERVE_FAILED')
  const value=await response.json();if(value.receipt?.status!=='CONFIRMED'||value.receipt.id!=='account-retention-v1:'+operationId)throw Error('RETENTION_RECEIPT_MISMATCH')
  return value
 }
 const prior=await observe();if(prior)return{...prior,reconciled:true,postRequests:0}
 // At most ONE POST. Lost/error response is observed, never resent in this run.
 try{await fetcher(base,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({operationId}),signal:AbortSignal.timeout(20000)})}catch{/* independent receipt observation is mandatory */}
 const confirmed=await observe();if(!confirmed)throw Error('RETENTION_UNCERTAIN_RECONCILE_REQUIRED')
 return{...confirmed,reconciled:true,postRequests:1}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const operationId=retentionOperation(process.env.GITHUB_RUN_ID??'')
 if(process.argv[2]==='intent'){writeFileSync('account-retention-intent.json',JSON.stringify({operationId,at:new Date(),kind:'ACCOUNT_RETENTION_ONLY'}));console.log({operationId,intent:true})}
 else executeRetention({origin:process.env.ACCOUNT_MAINTENANCE_ORIGIN,secret:process.env.ACCOUNT_MAINTENANCE_SECRET,operationId}).then(receipt=>{writeFileSync('account-retention-receipt.json',JSON.stringify(receipt));console.log({operationId,status:'CONFIRMED',postRequests:receipt.postRequests})}).catch(()=>{console.error({stage:'ACCOUNT_RETENTION',code:'RETENTION_EXECUTION_FAILED_RECONCILE'});process.exitCode=1})
}
