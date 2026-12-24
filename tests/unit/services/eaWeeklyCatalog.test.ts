import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {EA_CHECK_INTERVAL_MS,weeklyCheckDue,gameRemovalLabel,prepareWeeklyCatalog,type NativeInput,type NativeRow} from '../../../lib/eaWeeklyCatalog'
import {officialSquadReference,runWeeklyRosterCheck,boundedOfficialRead,type WeeklyConfig} from '../../../services/eaWeeklyRosterWorker'

const base='https://eafc27.content.easports.com/authorized/'
const schema='b41ea02452b29b3722aea0addd0cfb7c107a6e07'
const player=(id:number):NativeRow=>({playerid:id,gender:0,birthdate:150000,overallrating:60,potential:70,firstnameid:1,lastnameid:2,commonnameid:0,preferredposition1:14,trait1:0,role1:0})
function input(version:string,rows:NativeRow[]):NativeInput{return{version,sha256:'a'.repeat(64),schemaHash:schema,detectedAt:'2026-12-16T00:00:00.000Z',expectedPlayers:rows.length,complete:true,tables:[{name:'players',records:rows},{name:'dcplayernames',records:[{nameid:1,name:'A'},{nameid:2,name:'B'}]},{name:'teams',records:[{teamid:1,teamname:'Club'}]},{name:'teamplayerlinks',records:rows.map(r=>({playerid:r.playerid,teamid:1,jerseynumber:10}))},{name:'leagueteamlinks',records:[{teamid:1,leagueid:1}]}]}}
const xml=(v='1202')=>`<squad><squadInfoSet><squadInfo platform="pc64"><dbMajor>${v}</dbMajor><dbMajorLoc>fc/fclive/genxtitle/roster/pc64/squads_20261215_${v}_1_123.bin</dbMajorLoc><dbSchemaCRC>${schema}</dbSchemaCRC></squadInfo></squadInfoSet></squad>`
test('weekly cadence and explicit manual execution',()=>{const last='2026-12-01T00:00:00.000Z';assert.equal(weeklyCheckDue(last,new Date(Date.parse(last)+EA_CHECK_INTERVAL_MS-1)),false);assert.equal(weeklyCheckDue(last,new Date(Date.parse(last)+EA_CHECK_INTERVAL_MS)),true);assert.equal(weeklyCheckDue(last,new Date(last),true),true)})
test('complete source: additions, preservation and real data independence',()=>{const p=prepareWeeklyCatalog(input('1199',[player(1),player(2)]),input('1202',[player(1),player(3)]),[]);assert.equal(p.diff.counts.ADDED,1);assert.equal(p.diff.counts.REMOVED,1);const removed=p.plan.find(r=>r.eaId==='2')!;assert.equal(removed.deleteAllowed,false);assert.equal(removed.removal?.keepLastGameData,true);assert.equal(removed.removal?.realStatusUnchanged,true);assert.equal(removed.removal?.pt,gameRemovalLabel('pt'));assert.equal(removed.removal?.en,'No longer available in EA FC 27.');assert.equal(p.databaseWrites,0)})
test('return requires evidence; it reuses an existing identity',()=>{const old=input('1199',[player(1)]),current=input('1202',[player(1),player(3)]);const p=prepareWeeklyCatalog(old,current,[{eaId:'3',playerId:'existing',birthDate:null,gameAvailable:false}]);const r=p.plan.find(r=>r.eaId==='3')!;assert.equal(r.action,'RETURNED');assert.equal(r.playerId,'existing');assert.equal(r.deleteAllowed,false)})
test('incomplete source never produces removals',()=>{const current=input('1202',[player(1)]);current.complete=false;assert.throws(()=>prepareWeeklyCatalog(input('1199',[player(1),player(2)]),current,[]),/INCOMPLETE/)})
test('duplicate IDs and schema/version regression fail closed',()=>{assert.throws(()=>prepareWeeklyCatalog(input('1199',[player(1)]),input('1202',[player(1),player(1)]),[]),/DUPLICATE/);assert.throws(()=>prepareWeeklyCatalog(input('1202',[player(1)]),input('1199',[player(1)]),[]),/VERSION_OR_SCHEMA/);const c=input('1202',[player(1)]);c.schemaHash='unknown';assert.throws(()=>prepareWeeklyCatalog(input('1199',[player(1)]),c,[]),/VERSION_OR_SCHEMA/)})
test('identity conflicts held and missing fields never clear existing facts',()=>{const old=input('1199',[player(1),player(2)]),c=input('1202',[{...player(1),birthdate:150001},{...player(2),potential:null}]);const p=prepareWeeklyCatalog(old,c,[]);assert.equal(p.plan.find(r=>r.eaId==='1')?.status,'HELD_IDENTITY');assert(!p.diff.changes.find(r=>r.eaId==='2')!.fields.some(f=>f.field==='potential'));assert(p.diff.changes.find(r=>r.eaId==='2')!.unavailableFields.includes('potential'))})
test('all seven positions and every native role/trait slot retained',()=>{const p=prepareWeeklyCatalog(input('1199',[player(1)]),input('1202',[{...player(1),preferredposition7:25,role9:92,icontrait2:512}]),[]);assert((p.snapshot.players[0].fields.positions as number[]).includes(25));assert.equal((p.snapshot.players[0].fields.roles as Record<string,number>).role9,92);assert(p.diff.changes[0].fields.some(f=>f.field==='playStyles.rawBitfields.icontrait2'))})
test('native physique-only updates are queued without reopening photographs of existing players',()=>{const p=prepareWeeklyCatalog(input('1199',[{...player(1),weight:70}]),input('1202',[{...player(1),weight:72}]),[]);assert.equal(p.coreCounts.UPDATED,0);assert.equal(p.diff.counts.UPDATED,1);assert.deepEqual(p.plan[0].nativeChangedFields,['players.weight']);assert.equal(p.fieldCounts['players.weight'],1);assert.equal(p.plan[0].rawNative?.weight,72);assert.equal(p.plan[0].queues.length,0)})
test('official manifest cannot redirect acquisition to other origin or edition',()=>{assert.equal(officialSquadReference(xml(),base).version,'1202');assert.throws(()=>officialSquadReference(xml().replace('fc/fclive/','https://other.test/'),base),/PATH/);assert.throws(()=>officialSquadReference(xml(),'https://other.test/'),/ORIGIN/);assert.throws(()=>officialSquadReference('<!DOCTYPE x>'+xml(),base),/ENTITY/)})
test('429 stops immediately and oversized body is rejected',async()=>{let calls=0;const denied=(async()=>{calls++;return new Response('',{status:429})}) as typeof fetch;await assert.rejects(()=>boundedOfficialRead(base,100,denied),/RATE_LIMIT/);assert.equal(calls,1);await assert.rejects(()=>boundedOfficialRead(base,2,(async()=>new Response('large')) as typeof fetch),/DOWNLOAD_LIMIT/)})

test('a future revision compares with the latest accepted snapshot', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'futscout-incremental-'))
  try {
    const baselineFile = path.join(root, 'baseline.json'), catalogueFile = path.join(root, 'catalogue.json')
    await fs.writeFile(baselineFile, JSON.stringify(input('1199', [player(1)])))
    await fs.writeFile(catalogueFile, '[]')
    const config: WeeklyConfig = { schemaVersion: 1, autoWrite: false, storageDir: path.join(root, 'state'),
      manifestUrl: base + 'rosterupdate.xml', assetBaseUrl: base, baselineFile, catalogueFile, expectedSchemaHash: schema }
    let version = '1202'
    const fetcher = (async (url: URL | string) => new Response(String(url).endsWith('.xml') ? xml(version) : 'bytes-' + version)) as typeof fetch
    const decode = async () => input(version, [player(1), player(2)])
    const first = await runWeeklyRosterCheck(config, decode, { manual: true, fetcher })
    assert.equal(first.counts?.ADDED, 1)
    version = '1203'
    const next = await runWeeklyRosterCheck(config, decode, { manual: true, fetcher })
    assert.equal(next.counts?.ADDED, 0)
    assert.equal(next.counts?.UNCHANGED, 2)
  } finally { await fs.rm(root, { recursive: true, force: true }) }
})
test('real worker idempotency, no download/decode on unchanged manifest reference',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'futscout-weekly-'));try{const previous=input('1199',[player(1)]);await fs.writeFile(path.join(root,'base.json'),JSON.stringify(previous));await fs.writeFile(path.join(root,'catalogue.json'),'[]');const config:WeeklyConfig={schemaVersion:1,autoWrite:false,storageDir:path.join(root,'state'),manifestUrl:base+'rosterupdate.xml',assetBaseUrl:base,baselineFile:path.join(root,'base.json'),catalogueFile:path.join(root,'catalogue.json'),expectedSchemaHash:schema};let downloads=0,decodes=0;const fetcher=(async(u:URL|string)=>{if(String(u).endsWith('.xml'))return new Response(xml());downloads++;return new Response('asset')}) as typeof fetch;const decode=async()=>{decodes++;return input('1202',[player(1),player(2)])};const first=await runWeeklyRosterCheck(config,decode,{manual:true,fetcher});assert.equal(first.status,'PREPARED_NOT_PUBLISHED');assert.equal(first.databaseWrites,0);const second=await runWeeklyRosterCheck(config,decode,{manual:true,fetcher});assert.equal(second.status,'UNCHANGED_NO_CATALOGUE_WRITES');assert.equal(downloads,1);assert.equal(decodes,1);const skip=await runWeeklyRosterCheck(config,decode,{fetcher});assert.equal(skip.requests,0)}finally{await fs.rm(root,{recursive:true,force:true})}})
