// Small synthetic-only test of the new bulk staging path; never loads a destination URL.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {Client} from 'pg';import {PrismaPg} from '@prisma/adapter-pg';
import {PrismaClient} from '../../app/generated/prisma/client';
import {createFC27StageBatchWriter} from '../../services/fc27EconomicBatchStage';
import {prepareFC27Writes} from '../../services/fc27EconomicPreparation';
import {economicFingerprint} from '../../lib/economicData/value';
const dir=path.resolve('audit/output/fc27-global-batch-rehearsal-'+Date.now()),bin=path.resolve('audit/output/postgres17-portable-01/distribution/pgsql/bin'),cluster=dir+'/cluster',port=55981;fs.mkdirSync(dir,{recursive:true});
const run=(tool:string,args:string[])=>{const r=spawnSync(bin+'/'+tool+'.exe',args,{windowsHide:true,encoding:'utf8',timeout:30000});assert.equal(r.status,0,'ISOLATED_'+tool+'_FAILED');};
let db:Client|undefined,prisma:PrismaClient|undefined,started=false;
try{run('initdb',['-D',cluster,'-U','global_fixture','-A','trust','--no-locale','-E','UTF8']);run('pg_ctl',['-D',cluster,'-l',dir+'/postgres.log','-o',`-h 127.0.0.1 -p ${port}`,'-w','start']);started=true;
 db=new Client({host:'127.0.0.1',port,user:'global_fixture',database:'postgres',ssl:false});await db.connect();const identity=(await db.query("SELECT current_setting('data_directory') directory,host(inet_server_addr()) address,inet_server_port() port")).rows[0];assert.equal(fs.realpathSync(identity.directory).toLowerCase(),fs.realpathSync(cluster).toLowerCase());assert.equal(identity.address,'127.0.0.1');assert.equal(identity.port,port);
 await db.query('CREATE TABLE "Player"(id text PRIMARY KEY,"externalId" text UNIQUE,"dateOfBirth" timestamptz)');
 for(const name of ['20261006000000_player_economic_data_v1','20261020000000_economic_amount_precision_38_18'])await db.query(fs.readFileSync('prisma/migrations/'+name+'/migration.sql','utf8'));
 await db.query('INSERT INTO "Player" VALUES($1,$2,$3),($4,$5,$6)',['fixture-one','100001','2000-01-01','fixture-two','100002','2000-02-02']);
 prisma=new PrismaClient({adapter:new PrismaPg({host:'127.0.0.1',port,user:'global_fixture',database:'postgres',ssl:false,max:2})});
 const rows=[{eaId:100001,wageOriginalRaw:42,contractValidUntilRaw:2029,releaseClauseRaw:1000,birthDate:'2000-01-01',fictionalEvidence:null},{eaId:100002,wageOriginalRaw:99,contractValidUntilRaw:2030,releaseClauseRaw:0,birthDate:'2000-02-02',fictionalEvidence:null}];
 const catalog=rows.map((r,i)=>({id:i?'fixture-two':'fixture-one',externalId:String(r.eaId),birthDate:r.birthDate,hasRealIdentity:true}));
 const gate={enabled:true,currency:'EUR',period:'WEEK' as const,unitEvidence:'SYNTHETIC',commercialRights:'CONFIRMED' as const,rightsEvidence:'SYNTHETIC',artifactHash:'a'.repeat(64)};
 const plans=prepareFC27Writes(rows,catalog,gate,'2026-12-04T00:00:00Z').writes,grants=(['WAGE_WEEKLY','CONTRACT_UNTIL','RELEASE_CLAUSE'] as const).map(field=>({provider:'FC27_CAREER',context:'EA_CAREER' as const,field,evidenceRef:'fc27/'+gate.artifactHash}));
 const write=createFC27StageBatchWriter(prisma,grants),count=async()=> (await db!.query('SELECT (SELECT count(*)::int FROM "PlayerEconomicState") states,(SELECT count(*)::int FROM "PlayerEconomicObservation") observations,(SELECT count(*)::int FROM "PlayerEconomicCurrent") currents')).rows[0];
 const receipt=await write(plans);assert.equal(receipt.length,6);assert.deepEqual(await count(),{states:6,observations:6,currents:0});
 const independent=await prisma.playerEconomicObservation.findMany({where:{requestId:{in:plans.map(p=>p.requestId)}},include:{state:true}});assert.equal(independent.length,6);for(const p of plans){const o=independent.find(o=>o.requestId===p.requestId)!;assert.equal(o.state.contentHash,economicFingerprint(p.state));}
 await write(plans);assert.deepEqual(await count(),{states:6,observations:6,currents:0});
 await assert.rejects(write([{...plans[0],selectCurrent:true}]),/SCOPE/);await assert.rejects(createFC27StageBatchWriter(prisma,[])(plans),/UNAUTHORIZED/);
 const changed=structuredClone(plans[0]);changed.state.amount='43.00';await assert.rejects(write([changed]),/IDEMPOTENCY_CONFLICT/);assert.deepEqual(await count(),{states:6,observations:6,currents:0});
 const badBirth=structuredClone(plans[0]);badBirth.expectedBirthDate='2001-01-01';badBirth.state.metadata.fc27BirthDate='2001-01-01';badBirth.state.metadata.fc27SourceBirthDate='2001-01-01';badBirth.requestId='birth_conflict';await assert.rejects(write([badBirth]),/BIRTH_IDENTITY_CONFLICT/);
 await db.query(`CREATE FUNCTION fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."requestId"='forced_failure' THEN RAISE EXCEPTION 'FIXTURE_FAILURE'; END IF; RETURN NEW; END $$;CREATE TRIGGER fixture_fail BEFORE INSERT ON "PlayerEconomicObservation" FOR EACH ROW EXECUTE FUNCTION fixture_fail()`);
 changed.requestId='forced_failure';await assert.rejects(write([changed]),/FIXTURE_FAILURE/);assert.deepEqual(await count(),{states:6,observations:6,currents:0});
 const report={status:'SYNTHETIC_BATCH_REHEARSAL_PASS',isolation:identity,synthetic:true,fields:6,idempotence:true,independentRead:true,identityConflictRejected:true,authorizationRejected:true,currentSelectionRejected:true,observationFailureRolledBack:true,idempotencyConflictRolledBack:true,productionConnectionsUsed:false};fs.writeFileSync(dir+'/receipt.private.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await prisma?.$disconnect();await db?.end();if(started)run('pg_ctl',['-D',cluster,'-m','fast','-w','stop']);}
