import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { readFile, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import test from 'node:test'
import { catalogueGateway, gatewayPath, gatewayScope, parseGatewayActors, type GatewayCall } from '../../../../services/catalogueGateway'
import { catalogueGatewayStore } from '../../../../services/catalogueGatewayStore'
import { Pool } from 'pg'
import { projectEaSelection, projectedWriterManifest } from '../../../../lib/eaSelectionProjection'
import { readSelectedEaCatalog, type SelectedEaCatalog } from '../../../../lib/selectedEaCatalog.server'
import { EA_OUTFIELD_ATTRIBUTE_FIELDS } from '../../../../lib/eaRosterAttributeAdapter'
import type { NativeInput, NativeRow } from '../../../../lib/eaWeeklyCatalog'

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
    const confirm = {...call,transition:'CONFIRMED'}
    const confirmNonce = randomUUID()
    const dispatch = catalogueGatewayStore(pool)
    const interrupted = catalogueGateway({actors,scope,now,dispatch:async command=>{
      await dispatch(command)
      throw Error('INJECTED_RESPONSE_LOSS_AFTER_COMMIT')
    }})
    assert.equal((await interrupted(request('execution',confirm,{id:confirmNonce}))).status,503)
    gateway=build()
    assert.equal((await run('execution',{...call,transition:'OBSERVE'})).result,'CONFIRMED')
    assert.equal((await run('execution',confirm,confirmNonce)).result,'CONFIRMED')
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM futscout_catalog.gateway_request WHERE nonce=$1',[confirmNonce])).rows[0].count,1)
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
      'CREATE TABLE "Player"(id text PRIMARY KEY,"externalId" text UNIQUE,"clubId" text,"eaImportVisibility" text,"eaFreeAgentEvidence" text,"updatedAt" timestamptz,slug text UNIQUE,name text,"dateOfBirth" date,position text,"officialOverall" int,potential int,nationality text,"secondaryPositions" text[],"createdAt" timestamptz)',
      'CREATE TABLE "EaMaleImportBatch"("batchId" text PRIMARY KEY,"batchHash" text,"selectionHash" text,status text,"sourceBinaryHash" text,"sourceCommit" text,"clubStatus" text)',
      'CREATE TABLE "EaMaleImportEntry"("batchId" text,"externalId" text PRIMARY KEY,"playerId" text,"contentHash" text,"clubExternalId" text,status text,"publishedAt" timestamptz,"rolledBackAt" timestamptz,"clubStatus" text)',
      'CREATE TABLE "EaMaleImportEvent"("eventId" uuid PRIMARY KEY,"batchId" text,"externalId" text,action text,"contentHash" text)',
      'CREATE TABLE "PlayerGoalkeeperAttributes"(id text PRIMARY KEY,"playerId" text,diving int,handling int,kicking int,positioning int,reflexes int,provider text,"observedAt" timestamptz,"payloadHash" text,"createdAt" timestamptz,"updatedAt" timestamptz)',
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
    await pool.query("INSERT INTO \"Player\" (id,\"externalId\",\"clubId\",\"eaImportVisibility\",\"eaFreeAgentEvidence\",\"updatedAt\") VALUES ('existing-id','800999','club','PUBLIC','UNKNOWN',now())")
    gateway=catalogueGateway({actors,scope,now,dispatch:catalogueGatewayStore(pool,{project,target:{...target,kind:'production'}})})
    assert.equal((await run('admission',{...admit,release:writerRelease})).result,true)
    const handoff='1'.repeat(64), worker='9'.repeat(40)
    manifest.source.commit=worker
    const batchKey=digest(JSON.stringify(['2'.repeat(64),sourceSha,deployments.baseline,previousSelection]))
    manifest.batches[0].id=`catalog-${batchKey}-1`
    const stage={op:'writerStage',handoff,plan:'2'.repeat(64),build:'1203',worker,run:'1234',attempt:'1',
      source:sourceSha,baseline:deployments.baseline,previousSelection,manifest:JSON.stringify(manifest)}
    assert.equal((await run('execution',stage)).status,403)
    assert.equal((await run('admission',{...stage,source:'f'.repeat(64)})).status,503)
    const stageNonce=randomUUID()
    const firstStage=await run('admission',stage,stageNonce)
    assert.equal(firstStage.status,200)
    const staged=firstStage.result
    assert.match(staged.players['800123'],/^[a-f0-9-]{36}$/)
    assert.deepEqual((await run('admission',stage,stageNonce)).result,staged)
    assert.deepEqual((await run('admission',stage)).result.players,staged.players)
    assert.equal((await pool.query('SELECT count(*)::int AS count FROM "Player" WHERE "externalId"=$1',[body.eaPlayerId])).rows[0].count,1)
    const bind={op:'writerBindPlan',release:writerRelease,previousSelection,candidateSelection,manifest:stage.manifest,stageNonce,handoff}
    assert.equal((await run('admission',{...bind,handoff:'a'.repeat(64)})).status,503)
    assert.equal((await run('admission',{op:'writerBind',release:writerRelease,previousSelection,candidateSelection,manifest:stage.manifest})).status,503)
    assert.deepEqual((await run('admission',bind)).result,staged.players)
    const {rows:[bound]}=await pool.query('SELECT manifest FROM futscout_catalog.writer_manifest WHERE release_hash=$1',[writerRelease])
    assert.equal(JSON.parse(bound.manifest).catalogueBinding.plan,stage.plan)
    assert.equal(JSON.parse(bound.manifest).catalogueBinding.candidate,deployments.candidate)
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
    assert.equal((await run('execution',{...rollbackCommand,op:'finish',completed:true,eaId:undefined})).result,true)
    assert.equal((await run('admission',{op:'retire',release:writerRelease})).result,true)
    const materializeModule=process.env.CATALOGUE_MATERIALIZE_MODULE
    if (materializeModule) {
      const material=await import(pathToFileURL(materializeModule).href)
      const {cataloguePromoter}=await import(pathToFileURL(path.join(path.dirname(materializeModule),'catalogue-promoter.mjs')).href)
      const {submitCatalogueDeployment}=await import(pathToFileURL(path.join(path.dirname(materializeModule),'catalogue-cloud-deployment.mjs')).href)
      const sourceDate='2000-01-01'
      const observedAt='2026-12-18T16:00:00.000Z'
      const nativeBirth=Math.round((Date.parse(sourceDate)-Date.UTC(1582,9,14))/86400000)
      const raw=(id:number,overall=60,keeper=false):NativeRow=>({
        ...Object.fromEntries(Object.values(EA_OUTFIELD_ATTRIBUTE_FIELDS).map(field=>[field,60])),
        playerid:id,birthdate:nativeBirth,gender:0,overallrating:overall,potential:70,preferredposition1:keeper?0:25,
        preferredposition2:keeper?-1:27,firstnameid:1,lastnameid:2,height:182,weight:79,skillmoves:3,
        weakfootabilitytypecode:3,preferredfoot:1,internationalrep:1,bodytypecode:1,nationality:14,
        trait1:overall===62?8:0,trait2:0,icontrait1:0,icontrait2:0,contractvaliduntil:overall===62?2031:2029,
      })
      const make=(version:string, players:NativeRow[], transferred:boolean):NativeInput=>({
        version,sha256:digest(version),schemaHash:'fixture-schema',detectedAt:observedAt,expectedPlayers:players.length,complete:true,
        tables:[
          {name:'players',records:players},{name:'teams',records:[{teamid:101,teamname:'First Club'},{teamid:102,teamname:'Second Club'}]},
          {name:'leagues',records:[{leagueid:7,isinternationalleague:0,iswomencompetition:0}]},
          {name:'teamplayerlinks',records:players.map(player=>({playerid:player.playerid,teamid:transferred&&player.playerid===810001?102:101,jerseynumber:8}))},
          {name:'leagueteamlinks',records:[{leagueid:7,teamid:101},{leagueid:7,teamid:102}]},
          {name:'playerloans',records:[]},{name:'dcplayernames',records:[{nameid:1,name:'Fixture'},{nameid:2,name:'Player'}]},
        ],
      })
      const fillers=Array.from({length:20},(_,n)=>raw(810100+n))
      const before=make('1202',[raw(810001),raw(810002),...fillers],false)
      const after=make('1203',[raw(810001,62),raw(810003),raw(810004,66,true),...fillers],true)
      const prior=JSON.parse(JSON.stringify({
        schemaVersion:1,edition:'FC27',version:'1202',snapshotId:digest('prior'),sourceSha256:before.sha256,
        players:Object.fromEntries([810001,810002,810003,...fillers.map(row=>row.playerid)].map(id=>
          [String(id),{playerId:'existing-'+id,birthDate:sourceDate,available:id!==810003,lastVersion:'1202',observedAt,overall:60,
            potential:70,position:'ATA',positions:['PE'],attributes:{acceleration:60},roles:null,playStyles:'UNCHANGED',
            height:182,weight:79,skillMoves:3,weakFoot:3,foot:1,reputation:1,bodyCode:1,accelerate:null,
            club:{eaId:'101',name:'First Club',shirt:8},...(id===810002?{contractUntilYear:2029}:{}),
          }])),
      })) as SelectedEaCatalog
      await pool.query("INSERT INTO \"Club\" VALUES ('second-club','102','PUBLIC')")
      for (const [id,row] of Object.entries(prior.players)) {
        await pool.query('INSERT INTO "Player"(id,"externalId","dateOfBirth","eaImportVisibility") VALUES ($1,$2,$3,$4)',
          [row.playerId,id,row.birthDate,'PUBLIC'])
      }
      const bytes=Buffer.from(JSON.stringify(prior))
      const baseline={id:'dpl_deltabaseline',version:'1202',project,release:digest(bytes.toString('utf8')),runtimeVariableNames:['DATABASE_URL'],appCommit:'a'.repeat(40)}
      const alias='futscout-fixture.vercel.app'
      const receipt={status:'NATIVE_CANDIDATE_VALIDATED',previous:'1202',version:'1203',providerCredits:0,productionWrites:0,
        manifestSha256:digest('manifest'),sourceSha256:after.sha256,planSha256:digest('projection delta')}
      const handoff=await import(pathToFileURL(path.join(path.dirname(materializeModule),'catalogue-candidate-handoff.mjs')).href)
      const {body}=handoff.prepareHandoff({...receipt,candidateSha256:digest(JSON.stringify(receipt))},
        {id:'321',attempt:'1',sha:'d'.repeat(40)})
      let effective=baseline.id
      let build: Record<string,unknown>
      let validatedSelection: SelectedEaCatalog
      const control=async(role:Fixture,data:object,opts?:{nonce?:string})=>{
        const reply=await run(role,data,opts?.nonce)
        assert.equal(reply.status,200)
        return reply.result
      }
      const projectRelease=cataloguePromoter({project,alias,gateway:(data:object)=>control('execution',data),
        verifyExclusiveAuthority:async()=>true,verify:async(expected:{id:string})=>assert.equal(effective,expected.id),
        transport:async(method:string,url:string)=>{
          if(method==='GET'&&url.startsWith('/v4/aliases/'))return {projectId:project,deploymentId:effective}
          if(method==='GET'&&url.endsWith(baseline.id))return {id:baseline.id,projectId:project,readyState:'READY',meta:{futscoutCatalogSha:baseline.release}}
          if(method==='GET'&&url.endsWith(String(build.id)))return build
          assert.equal(method,'POST')
          const oldDeploymentId=effective
          effective=String(build.id)
          return {alias,oldDeploymentId}
        },
      })
      const dir=await mkdtemp(path.join(tmpdir(),'futscout-selection-fixture-'))
      const uploaded = new Set<string>()
      const sourceIndex={commit:baseline.appCommit,selection:baseline.release,missing:[],files:[
        {file:'package.json',sha:'a'.repeat(40),size:123},
        {file:'private/ea-catalog/catalog-'+baseline.release+'.json',sha:'b'.repeat(40),size:bytes.length},
        {file:'private/ea-catalog/catalogue-release.json',sha:'c'.repeat(40),size:120},
      ]}
      const result=await material.runCatalogueRelease({
        body,baseline,priorBytes:bytes,verifiedPlan:{planSha256:receipt.planSha256,sourceSha256:after.sha256,registrationIds:['810004']},
        project:(reconciled:Record<string,{playerId:string;birthDate:string}>)=>projectEaSelection({prior,before,after,reconciled}),
        writerManifest:projectedWriterManifest,admission:(data:object,opts:{nonce?:string})=>control('admission',data,opts),alias,
        build:async({selection,staged}:{selection:{bytes:Buffer;sha256:string};staged:unknown})=>{
          const file=path.join(dir,'candidate.json')
          await writeFile(file,selection.bytes)
          validatedSelection=readSelectedEaCatalog(file,selection.sha256)
          build=await submitCatalogueDeployment({sourceIndex,baseline,selection,staged,provider:{
            findBuild:async()=>null,readAlias:async()=>effective,
            uploadFile:async({sha,body}:{sha:string;body:Buffer})=>{
              assert.equal(createHash('sha1').update(body).digest('hex'),sha)
              uploaded.add(sha)
            },
            createBuild:async(request:{autoAssignCustomDomains:boolean;files:{file:string;sha:string}[];meta:object})=>{
              assert.equal(request.autoAssignCustomDomains,false)
              assert.equal(request.files.filter(item=>uploaded.has(item.sha)).length,2)
              return {id:'dpl_deltacandidate',projectId:project,target:'production',readyState:'READY',env:['DATABASE_URL'],meta:request.meta}
            },
          }}
          )
          return build
        },
        verify:async()=>effective===baseline.id,promote:projectRelease,
      })
      assert.equal(result.status,'PUBLISHED')
      assert.equal(result.newRegistrations,1)
      assert.equal(result.historical,1)
      const final=validatedSelection!.players
      assert.equal(final['810001'].overall,62)
      assert.equal(final['810001'].club?.eaId,'102')
      assert.equal(final['810001'].contractUntilYear,2031)
      assert.equal(final['810001'].gameTraitFlags?.[0],8)
      assert.equal(final['810002'].available,false)
      assert.equal(final['810002'].contractUntilYear,2029)
      assert.equal(final['810003'].available,true)
      assert.equal(final['810003'].playerId,'existing-810003')
      const {rows:[fresh]}=await pool.query('SELECT id,"eaImportVisibility" AS visibility FROM "Player" WHERE "externalId"=$1',['810004'])
      assert.deepEqual(fresh,{id:final['810004'].playerId,visibility:'PUBLIC'})
    }

  }finally{ await pool.end() }
})
