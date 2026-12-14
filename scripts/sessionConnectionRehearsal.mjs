// No external URL accepted: owns, verifies and removes a fresh local PG17 cluster.
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import net from 'node:net'
const tooling = process.env.SESSION_DB_TOOLING_ROOT
assert.ok(tooling)
const { default: PG } = await import(pathToFileURL(join(resolve(tooling),'node_modules/embedded-postgres/dist/index.js')))
const temporary = await mkdtemp(join(tmpdir(),'futscout-pr75-fault-')), directory=join(temporary,'cluster')
const output=resolve('audit/output/session-connection-rehearsal');await mkdir(output,{recursive:true})
const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r))
const password=randomBytes(20).toString('hex'),database='pr75_fault_'+randomBytes(8).toString('hex')
const pg=new PG({databaseDir:directory,port,user:'fault_owner',password,persistent:true,createPostgresUser:false,autoRehydrateSymlinks:true,
 postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:()=>{}})
let started=false,admin
try{
 await pg.initialise();await pg.start();started=true;await pg.createDatabase(database);admin=pg.getPgClient(database);await admin.connect()
 assert.equal(resolve((await admin.query('SHOW data_directory')).rows[0].data_directory),resolve(directory))
 assert.equal((await admin.query('SELECT current_database() AS n')).rows[0].n,database)
 await admin.query(`CREATE ROLE fault_reader LOGIN PASSWORD '${password}';CREATE TABLE "FaultMarker"(n int);INSERT INTO "FaultMarker" VALUES(1);CREATE TABLE "Player"(id text PRIMARY KEY);GRANT USAGE ON SCHEMA public TO fault_reader;GRANT SELECT ON ALL TABLES IN SCHEMA public TO fault_reader;ALTER ROLE fault_reader SET default_transaction_read_only=on;`)
 const config=join(temporary,'config.json');await writeFile(config,JSON.stringify({host:'127.0.0.1',port,password,database,directory,ssl:false}))
 const env=Object.fromEntries(['PATH','SystemRoot','TEMP','TMP','HOME'].flatMap(k=>process.env[k]?[[k,process.env[k]]]:[]))
 const child=spawn(process.execPath,['--import','tsx','scripts/sessionConnectionCases.mts',config,join(output,'report.json')],{env,stdio:'inherit'})
 const code=await new Promise((yes,no)=>{child.once('error',no);child.once('exit',yes)})
 assert.equal(code,0,'connection regression failed')
}finally{
 await admin?.end();if(started)await pg.stop()
 assert.ok(temporary.startsWith(join(tmpdir(),'futscout-pr75-fault-')))
 await rm(temporary,{recursive:true,force:true})
 await writeFile(join(output,'cleanup.json'),JSON.stringify({removed:true,at:new Date().toISOString()}))
}
