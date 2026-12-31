import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as nodePath from 'node:path'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {CLUB_HISTORY_SUPPLEMENT_DIGEST} from '../../../lib/clubHistoryAdmission'

function reader(missing=false,production=false,gameOnly=false){let reads=0;const raw={digest:CLUB_HISTORY_SUPPLEMENT_DIGEST,policies:[{kind:'ENCYCLOPEDIA',credit:'Public author',url:'https://en.wikipedia.org/wiki/Synthetic',licenceUrl:'https://creativecommons.org/licenses/by-sa/4.0/',privateHash:'must-stay-private'}],clubs:[]}
 const service=loadCatalogModule<typeof import('../../../services/clubHistorySupplement.server')>('services/clubHistorySupplement.server.ts',{
  'server-only':{},'node:fs':{readFileSync:()=>{reads++;if(missing)throw Object.assign(new Error('Missing'),{code:'ENOENT'});return JSON.stringify(raw)}},'node:path':nodePath,
  '../lib/clubHistoryAdmission':{CLUB_HISTORY_SUPPLEMENT_DIGEST,clubHistorySupplementReader:(a:typeof raw,_scope:unknown,digest:string)=>{assert.equal(a.digest,digest);return()=>({titles:[],facts:{name:'Public name'}})}},
  '../lib/gamePublicClubDirectory':{gamePublicClubIds:()=>['9001']},'../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>null},
  '../lib/clubRealTeamIdentity':{realTeamProviderId:()=>null},'../lib/clubRealAvailability':{clubRealApplicability:()=>gameOnly?'GAME_ONLY_NO_REAL_COMPETITION':null},
 },{process:{cwd:()=>'/isolated-test',env:production?{VERCEL_ENV:'production'}:{}}})
 return{service,reads:()=>reads}
}
const club={id:'one',slug:'one',externalId:'9001',apiFootballId:null,leagueId:'game'}
test('the private supplement loads once and public credits omit capture and identity metadata',()=>{
 const r=reader();assert.equal(r.service.readClubHistorySupplement(club)?.facts.name,'Public name');r.service.readClubHistorySupplement(club);assert.equal(r.reads(),1)
 const credits=r.service.clubHistorySupplementCredits();assert.equal(credits.length,1);assert.doesNotMatch(JSON.stringify(credits),/privateHash|sha256|metadata|identity/)
})
test('Production requires the private artifact; development and documented Game-only cases do not invent history',()=>{
 assert.throws(()=>reader(true,true).service.readClubHistorySupplement(club),/SUPPLEMENT_REQUIRED/)
 assert.equal(reader(true).service.readClubHistorySupplement(club),null)
 const game=reader(false,true,true);assert.equal(game.service.readClubHistorySupplement(club),null);assert.equal(game.reads(),0)
})
