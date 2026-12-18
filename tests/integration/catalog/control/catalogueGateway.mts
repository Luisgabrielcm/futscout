import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { catalogueGateway, gatewayPath, gatewayScope, parseGatewayActors, type GatewayCall } from '../../../../services/catalogueGateway'
import { catalogueGatewayStore } from '../../../../services/catalogueGatewayStore'
import { Pool } from 'pg'

const scope = gatewayScope('futscout-fixture.vercel.app')
const fixtures = ['admission','execution','recovery'] as const
type Fixture = (typeof fixtures)[number]
const keys = Object.fromEntries(fixtures.map(name => [name,generateKeyPairSync('ed25519')])) as Record<Fixture,ReturnType<typeof generateKeyPairSync>>
const actors = parseGatewayActors(JSON.stringify(Object.fromEntries(fixtures.map(role =>
  [role,{role,publicKey:keys[role].publicKey.export({type:'spki',format:'pem'})}]))))
const time = '1797613200000'
const now = () => Number(time)
const release = 'a'.repeat(64)
const deployments = {baseline:'dpl_aaaaaa',candidate:'dpl_bbbbbb'}
const admit = {op:'admit',release,...deployments}

function request(role:Fixture,data:object, options:{id?:string,time?:string,actual?:string,scope?:string}={}) {
  const nonce=options.id??randomUUID()
  const timestamp=options.time??time
  const body=JSON.stringify(data)
  const h=createHash('sha256').update(body).digest('hex')
  const signature=sign(null,Buffer.from(['futscout-catalogue-v1','POST',gatewayPath,options.scope??scope,role,nonce,timestamp,h].join('\n')),keys[role].privateKey)
  return new Request('https://futscout-fixture.vercel.app'+gatewayPath,{method:'POST',body:options.actual??body,headers:{
    'Content-Type':'application/json','x-futscout-key':role,'x-futscout-time':timestamp,'x-futscout-nonce':nonce,'x-futscout-signature':signature.toString('base64url'),
  }})
}

test('rejects altered, expired, cross-role, oversized and arbitrary-SQL calls before dispatch',async()=>{
  const calls:GatewayCall[]=[]
  const gateway=catalogueGateway({actors,scope,now,dispatch:async call=>{calls.push(call);return true}})
  assert.equal((await gateway(request('execution',admit))).status,403)
  assert.equal((await gateway(request('admission',admit,{actual:JSON.stringify({...admit,release:'b'.repeat(64)})}))).status,401)
  assert.equal((await gateway(request('admission',admit,{time:String(now()-61_000)}))).status,401)
  assert.equal((await gateway(request('admission',admit,{scope:'0'.repeat(64)}))).status,401)
  assert.equal((await gateway(request('admission',{...admit,sql:'SELECT 1'}))).status,400)
  assert.equal((await gateway(request('admission',admit,{actual:'X'.repeat(4097)}))).status,413)
  assert.equal(calls.length,0)
  assert.equal((await gateway(request('admission',admit))).status,200)
  assert.equal(calls.length,1)
})

test('PostgreSQL persists signed replay, single owner and fenced recovery across handlers',async()=>{
  const port=Number(process.env.CATALOGUE_GATEWAY_TEST_PORT)
  const directory=process.env.CATALOGUE_GATEWAY_TEST_DIRECTORY
  assert(port>=1024&&port<=65535&&directory)
  const pool=new Pool({host:'127.0.0.1',port,user:'catalogue_gateway_fixture',password:process.env.CATALOGUE_GATEWAY_TEST_PASSWORD,
    database:'catalogue_gateway_fixture',max:4,connectionTimeoutMillis:5000})
  try {
    const actual=(await pool.query("SELECT current_setting('data_directory') AS dir,current_database() AS db,host(inet_server_addr()) AS host")).rows[0]
    assert.equal(actual.db,'catalogue_gateway_fixture')
    assert.equal(actual.host,'127.0.0.1')
    assert.equal(actual.dir.replaceAll('\\','/').toLowerCase(),directory.replaceAll('\\','/').toLowerCase())
    await pool.query(await readFile(new URL('../../../../scripts/catalogue-gateway.sql',import.meta.url),'utf8'))
    const build=()=>catalogueGateway({actors,scope,now,dispatch:catalogueGatewayStore(pool)})
    let gateway=build()
    const run=async(role:Fixture,data:object,id?:string)=>{
      const response=await gateway(request(role,data,{id}))
      return {status:response.status,...await response.json()}
    }
    assert.equal((await run('admission',admit)).result,true)
    const owner=randomUUID(),owner2=randomUUID()
    const claim={op:'claim',release,owner,mode:'publish',...deployments}
    const results=await Promise.all([run('execution',claim),run('execution',{...claim,owner:owner2})])
    assert.equal(results.filter(item=>item.result===true).length,1)
    assert.equal(results.filter(item=>item.result===false).length,1)
    const current=results[0].result===true?owner:owner2
    const call={op:'step',release,owner:current,step:'db-publish',transition:'INTENT'}
    const nonce=randomUUID()
    assert.equal((await run('execution',call,nonce)).result,'INTENT')
    gateway=build()
    assert.equal((await run('execution',call,nonce)).result,'INTENT')
    assert.equal((await run('execution',{...call,transition:'CONFIRMED'},nonce)).status,409)
    assert.equal((await run('admission',{op:'retire',release})).result,false)
    assert.equal((await run('execution',{...call,step:'alias-rollback'})).status,503)
    assert.equal((await run('execution',{...call,transition:'CONFIRMED'})).result,'CONFIRMED')
    assert.equal((await run('recovery',{op:'reconcile',owner:current,live:deployments.baseline,evidence:'c'.repeat(64)})).result,false)
    assert.equal((await run('execution',{op:'fence',owner:current,evidence:'c'.repeat(64)})).status,403)
    assert.equal((await run('recovery',{op:'fence',owner:current,evidence:'c'.repeat(64)})).result,true)
    assert.equal((await run('execution',{op:'owns',owner:current,release})).result,false)
    assert.equal((await run('recovery',{op:'reconcile',owner:current,live:deployments.baseline,evidence:'d'.repeat(64)})).result,true)
    const rollback=randomUUID()
    assert.equal((await run('execution',{...claim,owner:rollback,mode:'rollback'})).result,true)
    assert.equal((await run('execution',{op:'step',release,owner:rollback,step:'db-publish',transition:'OBSERVE'})).result,'CONFIRMED')
    assert.equal((await run('execution',{op:'step',release,owner:rollback,step:'db-rollback-800001',transition:'INTENT'})).result,'INTENT')
    assert.equal((await run('execution',{op:'step',release,owner:rollback,step:'db-rollback-800001',transition:'CONFIRMED'})).result,'CONFIRMED')
    assert.equal((await run('execution',{op:'finish',release,owner:rollback,completed:true})).result,true)
    assert.equal((await run('admission',{op:'retire',release})).result,true)
    assert.equal((await run('execution',claim)).result,false)
    await pool.query(await readFile(new URL('../../../../scripts/catalogue-gateway-writer.sql',import.meta.url),'utf8'))
    await pool.query([
      'CREATE TABLE "Club"(id text PRIMARY KEY,"externalId" text,"eaImportVisibility" text)',
      'CREATE TABLE "Player"(id text PRIMARY KEY,"externalId" text,"clubId" text,"eaImportVisibility" text,"eaFreeAgentEvidence" text,"updatedAt" timestamptz)',
      'CREATE TABLE "EaMaleImportBatch"("batchId" text PRIMARY KEY,"batchHash" text,"selectionHash" text,status text)',
      'CREATE TABLE "EaMaleImportEntry"("batchId" text,"externalId" text PRIMARY KEY,"playerId" text,"contentHash" text,"clubExternalId" text,status text,"publishedAt" timestamptz,"rolledBackAt" timestamptz)',
      'CREATE TABLE "EaMaleImportEvent"("eventId" uuid PRIMARY KEY,"batchId" text,"externalId" text,action text,"contentHash" text)',
    ].join(';'))
    const project='prj_abcdefgh'
    const previousSelection='3'.repeat(64), candidateSelection='4'.repeat(64)
    const sourceSha='b'.repeat(64), priority='c'.repeat(64)
    const body={
      eaPlayerId:'800123',name:'Synthetic Writer Integration',dateOfBirth:'2000-01-01',
      primaryPosition:'GOL',overall:63,potential:70,keeperAttributesOnly:true,priorityCategory:'ACTIVE_CLUB',
      priorityEvidenceHash:priority,attributes:{gkDiving:62,gkHandling:61,gkKicking:60,gkPositioning:62,gkReflexes:63},
      club:{eaTeamId:'101'},clubStatus:'KNOWN_CLUB',sourceTeamLinks:[{eaTeamId:'101',classification:'MALE_CLUB'}],issues:[],
    }
    const digest=(input:string)=>createHash('sha256').update(input).digest('hex')
    const contentHash=digest(JSON.stringify(body)), batchHash=digest(contentHash)
    const manifest={source:{commit:'fixture',binarySha256:sourceSha,rosterDate:null,rightsForPublicUse:'APPROVED'},
      priorityManifestHash:priority,selectionHash:batchHash,candidates:[{...body,contentHash}],
      batches:[{id:'fixture-writer',status:'PREPARED_NO_WRITE',clubStatus:'KNOWN_CLUB',count:1,eaPlayerIds:[body.eaPlayerId],batchHash,publicationAllowed:false}]}
    const writerRelease=digest(JSON.stringify([scope,[[deployments.baseline,project,previousSelection],[deployments.candidate,project,candidateSelection]],candidateSelection,[body.eaPlayerId]]))
    const target=(await pool.query("SELECT current_database() AS database,current_user AS user,(SELECT oid::text FROM pg_database WHERE datname=current_database()) AS \"databaseOid\",(pg_control_system()).system_identifier::text AS \"clusterId\"")).rows[0]
    await pool.query("INSERT INTO \"Club\" VALUES ('club','101','PUBLIC')")
    await pool.query("INSERT INTO \"Player\" VALUES ('synthetic-id','800123','club','STAGED','UNKNOWN',now()),('existing-id','800999','club','PUBLIC','UNKNOWN',now())")
    await pool.query("INSERT INTO \"EaMaleImportBatch\" VALUES ('fixture-writer',$1,$1,'STAGED')",[batchHash])
    await pool.query("INSERT INTO \"EaMaleImportEntry\" VALUES ('fixture-writer','800123','synthetic-id',$1,'101','STAGED',NULL,NULL)",[contentHash])
    gateway=catalogueGateway({actors,scope,now,dispatch:catalogueGatewayStore(pool,{project,target:{...target,kind:'production'}})})
    assert.equal((await run('admission',{...admit,release:writerRelease})).result,true)
    assert.deepEqual((await run('admission',{op:'writerBind',release:writerRelease,previousSelection,candidateSelection,manifest:JSON.stringify(manifest)})).result,{'800123':'synthetic-id'})
    const realOwner=randomUUID()
    const writerClaim={...claim,release:writerRelease,owner:realOwner}
    assert.equal((await run('execution',writerClaim)).result,true)
    const publish={op:'writerPublish',release:writerRelease,owner:realOwner}
    assert.equal((await run('execution',publish)).status,503)
    assert.equal((await run('execution',{...call,release:writerRelease,owner:realOwner})).result,'INTENT')
    assert.equal((await run('execution',publish)).result,true)
    assert.deepEqual((await run('execution',{...publish,op:'writerRows'})).result,{'800123':'PUBLIC'})
    assert.equal((await run('execution',{...call,release:writerRelease,owner:realOwner,transition:'CONFIRMED'})).result,'CONFIRMED')
    assert.equal((await run('execution',{op:'finish',release:writerRelease,owner:realOwner,completed:true})).result,true)
    const realRollback=randomUUID()
    assert.equal((await run('execution',{...writerClaim,owner:realRollback,mode:'rollback'})).result,true)
    const rollbackCommand={op:'writerRollback',release:writerRelease,owner:realRollback,eaId:'800123'}
    assert.equal((await run('execution',rollbackCommand)).status,503)
    assert.equal((await run('execution',{...call,release:writerRelease,owner:realRollback,step:'db-rollback-800123'})).result,'INTENT')
    assert.equal((await run('execution',{...rollbackCommand,eaId:'800999'})).status,503)
    assert.equal((await run('execution',rollbackCommand)).result,true)
    assert.deepEqual((await run('execution',{...rollbackCommand,op:'writerRows',eaId:undefined})).result,{'800123':'ROLLED_BACK'})
    assert.equal((await pool.query("SELECT \"eaImportVisibility\" AS visibility FROM \"Player\" WHERE id='existing-id'")).rows[0].visibility,'PUBLIC')

  }finally{ await pool.end() }
})
