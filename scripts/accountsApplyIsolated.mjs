import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {Pool} from 'pg';import {fileURLToPath} from 'node:url';
const __dirname=path.dirname(fileURLToPath(import.meta.url));
(async()=>{const root=path.resolve(__dirname,'..'),record=JSON.parse(fs.readFileSync(path.join(root,'../accounts-pg-fixture.private.json'))),u=new URL(record.url);
 if(record.environment!=='DISPOSABLE_LOCAL_ONLY'||record.state!=='READY'||u.hostname!=='127.0.0.1'||u.port!=='28472'||u.pathname!=='/fs_accounts_fixture')throw Error('ISOLATION_REQUIRED');
 const pool=new Pool({connectionString:record.url,max:1,query_timeout:20000}),c=await pool.connect();
 try{const [identity]=(await c.query('SELECT (pg_control_system()).system_identifier::text cluster,oid::text FROM pg_database WHERE datname=current_database()')).rows;
 const fingerprint=createHash('sha256').update(JSON.stringify([identity.cluster,identity.oid])).digest('hex'),tables=(await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(x=>x.tablename);
 if(tables.some(x=>['User','PersonalWorkspace'].includes(x))&&!tables.includes('_prisma_migrations'))throw Error('UNCERTAIN_SCHEMA_REQUIRES_RECONCILIATION');
 fs.writeFileSync(path.join(root,'../accounts-isolated-before.json'),JSON.stringify({at:new Date(),fingerprint,tables,readOnly:true}));
 execFileSync(process.execPath,[path.join(root,'node_modules/prisma/build/index.js'),'migrate','deploy','--config','prisma.accounts.config.ts'],{cwd:root,env:{...process.env,DATABASE_URL:undefined,DIRECT_URL:undefined,AUTH_DIRECT_URL:record.url},encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60000,windowsHide:true});
 const receipt=(await c.query('SELECT migration_name,checksum,finished_at,rolled_back_at FROM "_prisma_migrations" ORDER BY started_at')).rows;
 const migrationRoot=path.join(root,'prisma/accounts/migrations'),names=fs.readdirSync(migrationRoot).filter(name=>fs.existsSync(path.join(migrationRoot,name,'migration.sql'))).sort();
 if(receipt.length!==names.length||receipt.some(row=>!row.finished_at||row.rolled_back_at))throw Error('MIGRATION_NOT_CONFIRMED');
 for(const name of names){const row=receipt.find(row=>row.migration_name===name),expected=createHash('sha256').update(fs.readFileSync(path.join(migrationRoot,name,'migration.sql'))).digest('hex');if(row?.checksum!==expected)throw Error('MIGRATION_CHECKSUM_MISMATCH')}
 const after=(await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows.map(x=>x.tablename);if(after.some(x=>['Player','Club','League'].includes(x)))throw Error('CATALOGUE_TABLES_UNEXPECTED');
 fs.writeFileSync(path.join(root,'../accounts-isolated-migration-receipt.json'),JSON.stringify({at:new Date(),fingerprint,receipt,tables:after,production:false},null,2));console.log({fingerprint,migrations:receipt.length,tables:after.length,production:false});
 }finally{c.release();await pool.end()}
})().catch(e=>{console.log({stage:'ISOLATED_ACCOUNTS_MIGRATION',class:e.name,code:e.code,reason:/^[A-Z_]+$/.test(e.message)?e.message:undefined});process.exitCode=1});
