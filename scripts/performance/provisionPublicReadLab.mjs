// Explicit local-only provisioning. Never reads an inherited DSN or credentials.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'

assert.deepEqual(process.argv.slice(2),['--create'],'Explicit --create required')
const output=path.resolve('../../audit/output/public-projections-implementation')
assert(output.endsWith(path.normalize('audit/output/public-projections-implementation')))
const name='futscout_public_read_data_lab_'+Date.now()
assert(/^futscout_public_read_data_lab_\d+$/.test(name))
const url=database=>`postgresql://perf@127.0.0.1:55438/${database}`
const admin=new pg.Client({connectionString:url('postgres'),connectionTimeoutMillis:4000})
await admin.connect()
try {
  const {rows:[guard]}=await admin.query('SELECT inet_server_addr()::text host,inet_server_port() port,current_database() db')
  assert.deepEqual(guard,{host:'127.0.0.1/32',port:55438,db:'postgres'})
  const {rows:[busy]}=await admin.query("SELECT count(*)::int n FROM pg_stat_activity WHERE datname='perf_catalog_utf8'")
  assert.equal(busy.n,0,'Do not terminate other laboratory users to clone their fixture')
  await admin.query(`CREATE DATABASE "${name}" TEMPLATE perf_catalog_utf8`)
} finally {await admin.end()}
const db=new pg.Client({connectionString:url(name),connectionTimeoutMillis:4000})
await db.connect()
try {
  assert.equal((await db.query('SELECT current_database() db')).rows[0].db,name)
  const digest=async()=> (await db.query(`SELECT count(*)::int players,
    md5(string_agg(md5(to_jsonb(p)::text),'' ORDER BY p.id)) digest FROM public."Player" p`)).rows[0]
  const before=await digest()
  assert.equal((await db.query("SELECT to_regclass('futscout_read.source_metadata') present")).rows[0].present,null)
  await db.query(fs.readFileSync('prisma/migrations/20261225090000_public_read_projections/migration.sql','utf8'))
  assert.deepEqual(await digest(),before)
  const {rows:[tracking]}=await db.query('SELECT count(*)::int tables FROM futscout_read.public_source_tables')
  const receipt={database:name,local:true,source:'perf_catalog_utf8',playerIntegrity:before,trackedTables:tracking.tables,productionTouched:false}
  fs.writeFileSync(path.join(output,'full-data-lab.json'),JSON.stringify(receipt,null,2),{flag:'wx'})
  console.log(JSON.stringify(receipt))
} finally {await db.end()}
