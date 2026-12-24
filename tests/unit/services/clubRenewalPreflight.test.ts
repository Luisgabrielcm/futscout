import assert from 'node:assert/strict'
import test from 'node:test'
import type {PoolClient} from 'pg'
import {competitionHash} from '../../../lib/clubCompetitionIntegrity'
import {readClubRenewalPreflight} from '../../../services/clubRenewalPreflight'
const selection='a'.repeat(64)
function fixture(changed=false){
 const evidence={league:{},teams:{},standings:{},fixtures:{errors:[],results:1,paging:{current:1,total:1},response:[{fixture:{date:'2026-12-20T12:00:00Z',status:{short:'FT'}}}]}}
 const base={version:1,leagueId:'league',leagueCountry:'Example',providerLeagueId:99,season:2026,seasonStart:'2026-08-01',seasonEnd:'2027-05-01',fetchedAt:'2026-12-20T14:00:00Z',sourceHash:competitionHash([evidence.league,evidence.teams,evidence.standings,evidence.fixtures]),standingsId:'s',standingsHash:'b'.repeat(64),clubs:[{id:'club',slug:'club',apiFootballId:1,standingsId:'s',fixturesId:'f',fixtureHash:'c'.repeat(64)}]}
 const manifest={...base,contentHash:competitionHash(base)},calls:string[]=[]
 const db={query:async(sql:string)=>{calls.push(sql);if(sql.includes('p."sourceEvidence"'))return {rows:[{publicationId:'cp-'+manifest.contentHash,revision:2,manifest,sourceEvidence:evidence}]};if(sql.includes('JOIN "BrandAssetIdentity"'))return {rows:[{country:'Example',providerEntityId:'99'}]};if(sql.includes('FROM "Club" WHERE'))return {rows:[{id:'club',slug:changed?'unexpected':'club',apiFootballId:1,leagueId:'league',externalId:'1',eaImportVisibility:'PUBLIC'}]};return {rows:[]}}} as unknown as PoolClient
 return {db,calls}
}
test('renewal preflight reads league and all dependents in a read-only snapshot without Player coupling',async()=>{const f=fixture(),p=await readClubRenewalPreflight(f.db,{leagueId:'league',scope:{clubIds:['club'],groupIds:['league']},expectedSelection:selection,observeActive:async()=>({deployment:'dpl_ABCDEF',selection})});assert.equal(p.previousRevision,2);assert.equal(p.league.clubs.length,1);assert.equal(p.dependents.length,0);assert(f.calls.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));assert.equal(f.calls.at(-1),'COMMIT');assert(!f.calls.some(s=>/Player|UPDATE|INSERT|DELETE|LOCK TABLE/.test(s)))})
test('relevant identity divergence aborts without any write',async()=>{const f=fixture(true);await assert.rejects(readClubRenewalPreflight(f.db,{leagueId:'league',scope:{clubIds:['club'],groupIds:['league']},expectedSelection:selection,observeActive:async()=>({deployment:'dpl_ABCDEF',selection})}),/CLUB_PREFLIGHT_IDENTITY_CHANGED/);assert.equal(f.calls.at(-1),'ROLLBACK')})
test('a concurrent deployment change aborts the preflight',async()=>{const f=fixture();let reads=0;await assert.rejects(readClubRenewalPreflight(f.db,{leagueId:'league',scope:{clubIds:['club'],groupIds:['league']},expectedSelection:selection,observeActive:async()=>({deployment:++reads===1?'dpl_ABCDEF':'dpl_GHIJKL',selection})}),/CLUB_ACTIVE_DEPLOYMENT_CHANGED/);assert.equal(f.calls.at(-1),'ROLLBACK')})
