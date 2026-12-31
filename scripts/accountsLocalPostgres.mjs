/* Disposable local fixture ONLY. Does not read any production connection. */
import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {randomBytes} from 'node:crypto';import {fileURLToPath} from 'node:url';
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(__dirname,'..'),outside=path.resolve(root,'..'),bin='C:/Program Files/PostgreSQL/14/bin',dir=path.join(outside,'accounts-pg-fixture-v2'),configFile=path.join(outside,'accounts-pg-fixture.private.json');
if(fs.existsSync(configFile))throw Error('FIXTURE_ALREADY_EXISTS_RECONCILE_BEFORE_REUSE');
if(fs.existsSync(dir))throw Error('PARTIAL_FIXTURE_REQUIRES_INSPECTION');
fs.mkdirSync(dir);const password=randomBytes(32).toString('base64url'),pw=path.join(dir,'bootstrap.private.txt');fs.writeFileSync(pw,password,{mode:0o600});
const run=(name,args,env=process.env)=>execFileSync(path.join(bin,name+'.exe'),args,{env,windowsHide:true,encoding:'utf8',stdio:'ignore',timeout:60000});
try{
 run('initdb',['-D',path.join(dir,'data'),'-U','fs_accounts_test','--auth-host=scram-sha-256','--auth-local=scram-sha-256','--pwfile',pw,'-E','UTF8','--locale=C']);
 const url=`postgresql://fs_accounts_test:${encodeURIComponent(password)}@127.0.0.1:28472/fs_accounts_fixture`;
 const record={url,dir,secret:randomBytes(48).toString('base64url'),environment:'DISPOSABLE_LOCAL_ONLY',port:28472,state:'PREPARED'};
 fs.writeFileSync(configFile,JSON.stringify(record),{mode:0o600});
 run('pg_ctl',['-D',path.join(dir,'data'),'-l',path.join(dir,'postgres.log'),'-o','-h 127.0.0.1 -p 28472','-w','start']);
 run('createdb',['-h','127.0.0.1','-p','28472','-U','fs_accounts_test','fs_accounts_fixture'],{...process.env,PGPASSWORD:password});
 fs.writeFileSync(configFile,JSON.stringify({...record,state:'READY'}),{mode:0o600});
 console.log({ready:true,host:'127.0.0.1',port:28472,database:'fs_accounts_fixture',fingerprintPending:true,productionConnection:false});
}catch(e){console.log({stage:'LOCAL_FIXTURE_SETUP',class:e.name,code:e.code,status:e.status});process.exitCode=1}
finally{fs.rmSync(pw,{force:true})}
