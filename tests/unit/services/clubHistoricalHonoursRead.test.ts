import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as nodePath from 'node:path'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {CLUB_HISTORY_ARCHIVE_DIGEST} from '../../../lib/clubHistoricalHonours'

const digest=CLUB_HISTORY_ARCHIVE_DIGEST
const club={id:'synthetic-club',slug:'synthetic-club',externalId:'synthetic-ea',apiFootballId:123}
function reader(raw:string|Error,production=false){
 let reads=0,identity:unknown[]=[]
 const records=[{result:'CHAMPION'}]
 const subject=loadCatalogModule<typeof import('../../../services/clubHistoricalHonours.server')>('services/clubHistoricalHonours.server.ts',{
  'server-only':{},'node:fs':{readFileSync:()=>{reads++;if(raw instanceof Error)throw raw;return raw}},'node:path':nodePath,
  '../lib/clubHistoricalHonours':{CLUB_HISTORY_ARCHIVE_DIGEST,historicalHonoursReader:()=>((...args:unknown[])=>{identity=args;return records})},
  '../lib/gamePublicClubDirectory':{gamePublicClubIds:()=>['synthetic-ea']},'../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>null},
  '../lib/clubRealTeamIdentity':{realTeamProviderId:()=>123},
 },{process:{cwd:()=>'/isolated-test',env:production?{VERCEL_ENV:'production'}:{}}})
 return {module:subject,reads:()=>reads,identity:()=>identity,records}
}

test('private archive is read once, uses the exact identity and exposes only required public credits',()=>{
 const raw=JSON.stringify({digest,sources:[{authors:'Test author',url:'https://rsssf.org/example',sha256:'private-capture-hash',fetchedAt:'private-capture-date'}]})
 const r=reader(raw)
 assert.equal(r.module.readHistoricalClubHonours(club),r.records)
 assert.deepEqual(r.identity(),['synthetic-ea',123])
 assert.equal(r.module.readHistoricalClubHonours(club),r.records);assert.equal(r.reads(),1)
 assert.equal(JSON.stringify(r.module.clubHistoricalHonoursCredits()),JSON.stringify([{authors:'Test author',url:'https://rsssf.org/example'}]))
 assert.doesNotMatch(JSON.stringify(r.module.clubHistoricalHonoursCredits()),/sha256|private-capture|fetchedAt/)
})

test('Production cannot serve a missing or substituted archive',()=>{
 const missing=Object.assign(new Error('synthetic missing file'),{code:'ENOENT'})
 assert.throws(()=>reader(missing,true).module.readHistoricalClubHonours(club),/PRIVATE_ARCHIVE_REQUIRED/)
 assert.equal(reader(missing).module.readHistoricalClubHonours(club).length,0)
 assert.throws(()=>reader(JSON.stringify({digest:'b'.repeat(64)}),true).module.readHistoricalClubHonours(club),/PRIVATE_ARCHIVE_CHANGED/)
 const denied=Object.assign(new Error('synthetic access denied'),{code:'EACCES'})
 assert.throws(()=>reader(denied).module.readHistoricalClubHonours(club),/synthetic access denied/)
})
