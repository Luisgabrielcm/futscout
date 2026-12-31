import {test} from 'node:test'
import assert from 'node:assert/strict'
import {retentionOperation,executeRetention} from './accountRetentionExecutor.mjs'
test('retention lost-response reconciliation never repeats a committed POST',async()=>{
 const operationId=retentionOperation('12345'),receipt={receipt:{id:'account-retention-v1:'+operationId,status:'CONFIRMED'}},config={origin:'https://accounts.test',secret:'isolated-test-only-not-a-live-secret-2026',operationId};let committed=false,posts=0
 const fetcher=async(_url,options)=>{if(options.method==='POST'){posts++;committed=true;throw Error('lost response after commit')}return Response.json(committed?receipt:{},{status:committed?200:404})}
 assert.equal((await executeRetention({...config,fetcher})).postRequests,1);assert.equal((await executeRetention({...config,fetcher})).postRequests,0);assert.equal(posts,1);assert.equal(retentionOperation('12345'),operationId)
})
test('unknown retention result fails closed without a retry or false confirmation',async()=>{
 let posts=0;await assert.rejects(executeRetention({origin:'https://accounts.test',secret:'isolated-test-only-not-a-live-secret-2026',operationId:retentionOperation('12346'),fetcher:async(_url,options)=>{if(options.method==='POST'){posts++;throw Error('disconnected')}return Response.json({},{status:404})}}),/UNCERTAIN/);assert.equal(posts,1)
})
