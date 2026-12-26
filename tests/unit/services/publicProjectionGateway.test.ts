import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash,generateKeyPairSync,randomUUID,sign } from 'node:crypto'
import { catalogueGateway,gatewayPath,parseGatewayActors } from '../../../services/catalogueGateway'

test('precompilation requires the admission identity, deployment/version pins and rejects extra operations', async () => {
  const scope='a'.repeat(64), now=Date.now(), keys=Object.fromEntries(['admission','execution','recovery'].map(role=>[role,generateKeyPairSync('ed25519')]))
  const actors=parseGatewayActors(JSON.stringify(Object.fromEntries(Object.entries(keys).map(([role,key])=>[role,{role,publicKey:key.publicKey.export({type:'spki',format:'pem'})}]))))
  const calls:unknown[]=[]
  const gateway=catalogueGateway({actors,scope,now:()=>now,dispatch:async call=>{calls.push(call);return {ready:true}}})
  function request(role:string,body:object) {
    const text=JSON.stringify(body), nonce=randomUUID(), time=String(now), digest=createHash('sha256').update(text).digest('hex')
    const signature=sign(null,Buffer.from(['futscout-catalogue-v1','POST',gatewayPath,scope,role,nonce,time,digest].join('\n')),keys[role].privateKey)
    return new Request('https://futscout.invalid'+gatewayPath,{method:'POST',body:text,headers:{'Content-Type':'application/json',
      'x-futscout-key':role,'x-futscout-nonce':nonce,'x-futscout-time':time,'x-futscout-signature':signature.toString('base64url')}})
  }
  const packet={op:'publicReadCompile',deployment:'dpl_fixture123',revision:'b'.repeat(64),manifest:JSON.stringify([{kind:'player',slug:'fixture-player'}])}
  assert.equal((await gateway(request('execution',packet))).status,403)
  assert.equal((await gateway(request('recovery',packet))).status,403)
  assert.equal((await gateway(request('admission',{...packet,sql:'SELECT 1'}))).status,400)
  assert.equal((await gateway(request('admission',{...packet,revision:'latest'}))).status,400)
  assert.equal((await gateway(request('admission',{...packet,deployment:'https://other.invalid'}))).status,400)
  assert.equal(calls.length,0)
  assert.equal((await gateway(request('admission',packet))).status,200)
  const plan={op:'publicReadPlan',deployment:packet.deployment,revision:packet.revision,group:'player',cursor:'START'}
  assert.equal((await gateway(request('admission',plan))).status,200)
  assert.equal((await gateway(request('admission',{...plan,group:'membership'}))).status,200)
  assert.equal((await gateway(request('admission',{...plan,group:'secrets'}))).status,400)
  assert.equal(calls.length,3)
})
