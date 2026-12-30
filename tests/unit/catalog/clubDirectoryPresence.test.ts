import assert from 'node:assert/strict'
import test from 'node:test'
import {createElement,cache} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {gamePublicClubIds,gamePublicClubGroups,publicClubsInLeague} from '../../../lib/gamePublicClubDirectory'
import {gameCareerClubIds} from '../../../lib/gameCareerClubDirectory'
import {fc27ClubGameData} from '../../../lib/fc27ClubGameData'
import {clubRosterGroups} from '../../../lib/clubRosterGroups'
import {nativeClubRosterRoles,type NativeLineupIndex} from '../../../lib/squadNativeLineup'
import type {SelectedEaCatalog} from '../../../lib/selectedEaCatalog.server'
import {standingZone,standingZoneStage} from '../../../lib/clubStandingZones'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {parseDirectoryParams,directoryHref} from '../../../lib/directoryCatalogParams'
import * as directoryParams from '../../../lib/directoryCatalogParams'
import * as identityAliases from '../../../services/clubIdentityAliases'
import {catalogPlayer} from '../../fixtures/catalogPlayer'
import {mapDatabasePlayer} from '../../../mappers/mapDatabasePlayer'
import type {ReactNode} from 'react'

const selection={edition:'FC27',version:'1202'}
test('public presence retains all proven male clubs, independently of licensed players or Career import',()=>{
  const ids=gamePublicClubIds(selection)
  assert.equal(ids.length,684);assert.equal(new Set(ids).size,ids.length)
  assert(ids.every(id=>/^[1-9]\d*$/.test(id)));assert(!ids.includes('382'))
  assert.equal(ids.filter(id=>fc27ClubGameData(id).stars!==null).length,ids.length)
  assert.equal(ids.filter(id=>fc27ClubGameData(id).budgetEur!==null).length,684)
  assert.deepEqual(ids.filter(id=>fc27ClubGameData(id).budgetEur===null),[])
  assert(gameCareerClubIds(selection).every(id=>ids.includes(id)))
  const groups=gamePublicClubGroups(selection)
  for(const id of ids)assert.equal(groups.filter(group=>group.clubEaIds.includes(id)).length,1,id)
  for(const eaId of [76,1003,1014])assert(groups.some(group=>group.eaId===eaId&&group.name!=='—'&&group.clubEaIds.length))
  assert.deepEqual(publicClubsInLeague(selection,'not-a-native-league'),[])
  assert.deepEqual(gamePublicClubIds({...selection,version:'future'}),[])
  assert.deepEqual(gamePublicClubIds({...selection,sourceSha256:'0'.repeat(64)}),[])
})

for(const context of ['GAME','REAL'] as const)test(`${context}: eligibility and country intersect search before count and pagination; zero-player club remains`,async()=>{
  const calls: {where:Record<string,unknown>;take?:number;skip?:number}[]=[]
  const service=loadCatalogModule<typeof import('../../../services/clubService')>('services/clubService.ts',{
    'server-only':{},'./playerService':{},
    '../lib/directoryCatalogParams':directoryParams,
    './clubIdentityAliases':identityAliases,
    '../lib/prisma':{prisma:{club:{findUnique:async()=>null,count:async(q:typeof calls[number])=>{calls.push(q);return 1},findMany:async(q:typeof calls[number])=>{calls.push(q);return [{id:'empty',externalId:'32',name:'Leverkusen',slug:'leverkusen',imageUrl:null,league:{id:'l',name:'Bundesliga',slug:'bundesliga'}}]}}}},
    './clubCountryRead.server':{getPublicClubCountries:async()=>[{id:'empty',country:'Germany'}]},
    './searchEntities.server':{getSearchEntities:async()=>({clubs:[{id:'empty',name:'Leverkusen'}],leagues:[]})},
    './clubMembershipCatalog.server':{getClubMembershipIndex:async()=>new Map(),getVisibleGameClubMembership:async()=>new Map()},
    './brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map(),leagues:new Map()})},
  })
  const result=await service.getClubs({search:'Leverkusen',country:'Germany',membershipContext:context,page:2},{publicDirectory:true})
  assert.equal(result.clubs[0]._count.players,0)
  assert.equal(result.clubs[0].game.stars,fc27ClubGameData('32').stars)
  assert.deepEqual(calls[0].where,calls[1].where)
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0].where.externalId)),{in:gamePublicClubIds(selection)})
  const clauses=JSON.parse(JSON.stringify(calls[0].where.AND))
  assert.deepEqual(clauses[0],{id:{in:['empty']}})
  assert(clauses[1].id.in.includes('empty'))
  assert.equal(calls[1].take,24);assert.equal(calls[1].skip,24)
})

test('roster groups partition every page exactly once and never infer the remaining bench',()=>{
  const rows=Array.from({length:38},(_,i)=>({id:String(i)})),roles={starters:rows.slice(0,11).map(p=>p.id),substitutes:rows.slice(11,18).map(p=>p.id)}
  const grouped=clubRosterGroups([...rows,rows[0]],roles)
  assert.deepEqual(grouped.map(g=>g.players.length),[11,7,20])
  const pages=[rows.slice(0,24),rows.slice(24)].flatMap(page=>clubRosterGroups(page,roles).flatMap(g=>g.players.map(p=>p.id)))
  assert.equal(new Set(pages).size,38);assert.equal(pages.length,38)
  assert.deepEqual(clubRosterGroups(rows,{starters:[],substitutes:[]}).map(g=>g.players.length),[0,0,38])
})

test('native SUB and RES are distinct and all version/identity gates remain active',()=>{
  const codes=[0,3,4,6,7,9,13,15,23,25,27,28,29],hash='a'.repeat(64)
  const roster=codes.map((_,i)=>({id:'p'+i,externalId:String(100+i),slug:'player'+i,nativeIdentityVerified:true}))
  const selected={...selection,sourceSha256:hash,players:Object.fromEntries(roster.map(p=>[p.externalId,{playerId:p.id,available:true,position:p.id==='p0'?'GOL':'ATA',club:{eaId:'73'}}]))} as unknown as SelectedEaCatalog
  const index:NativeLineupIndex={version:'1202',sourceSha256:hash,clubs:{'73':codes.map((position,i)=>[100+i,position])}}
  const result=nativeClubRosterRoles(roster,selected,index)
  assert.equal(result.starters.length,11);assert.deepEqual(result.substitutes,['p11']);assert(!result.substitutes.includes('p12'))
  assert.deepEqual(nativeClubRosterRoles(roster,{...selected,version:'other'},index).starters,[])
  assert.deepEqual(nativeClubRosterRoles(roster.map(p=>({...p,nativeIdentityVerified:false})),selected,index).substitutes,[])
})

test('one accessible shared component represents official whole/half/zero/missing stars',()=>{
  const {default:Stars}=loadCatalogModule<typeof import('../../../app/components/ClubStars')>('app/components/ClubStars.tsx',{})
  for(const locale of ['pt','en'] as const){
    const html=renderToStaticMarkup(createElement(Stars,{locale,value:4.5}))
    assert.equal((html.match(/data-fill="full"/g)??[]).length,4);assert.equal((html.match(/data-fill="half"/g)??[]).length,1)
    assert.match(html,/aria-label="(?:Estrelas Game|Game stars): 4\.5\/5"/)
    assert.match(renderToStaticMarkup(createElement(Stars,{locale,value:0})),/0\/5/)
    for(const value of [null,-1,5.1,3.3,NaN])assert.doesNotMatch(renderToStaticMarkup(createElement(Stars,{locale,value})),/★/)
  }
})

test('zones and stages require explicit source text, never a guessed rank rule',()=>{
  const cases:Record<string,string>={'Promotion - Champions League (League phase)':'champions','Qualification - Europa League (Qualification)':'europa','Promotion - Conference League (Play Offs)':'conference','Promotion - Championship':'promotion','Promotion - Play Offs':'promotion-playoff','Relegation - Play Offs':'relegation-playoff','Relegation':'relegation','Promotion - Copa Libertadores (Group Stage)':'libertadores','Qualification - CONMEBOL Sudamericana':'sudamericana'}
  for(const [description,zone]of Object.entries(cases))assert.equal(standingZone(description),zone,description)
  for(const text of [undefined,'Champions League','Unknown - Champions League','Qualification - Unknown Cup'])assert.equal(standingZone(text),null)
  assert.equal(standingZoneStage('Qualification - Europa League (Qualification)','pt'),'Fase preliminar')
  assert.equal(standingZoneStage('Promotion - Conference League (Play Offs)','en'),'Playoffs')
})

test('country filters survive paging and locale URLs without changing the context',()=>{
  const parsed=parseDirectoryParams({country:' Germany ',membershipContext:'REAL',page:2})
  assert.equal(parsed.country,'Germany');assert.match(directoryHref('/en/clubes',parsed),/membershipContext=REAL&country=Germany&page=2/)
})

test('club country options use one bounded metadata read and one evidence batch, without inferring league country',async()=>{
  let metadata=0,evidence=0
  const {getPublicClubCountries}=loadCatalogModule<typeof import('../../../services/clubCountryRead.server')>('services/clubCountryRead.server.ts',{
    'server-only':{},react:{cache},'../lib/prisma':{prisma:{club:{findMany:async()=>{metadata++;return [1,2,3].map(id=>({id:String(id),externalId:String(id),apiFootballId:id,league:{id:'l',slug:'test',name:'Test'}}))}},$queryRaw:async()=>{evidence++;return []}}},
  })
  const rows=await getPublicClubCountries()
  assert.equal(metadata,1);assert.equal(evidence,1);assert.equal(rows.length,3)
  assert(rows.every(row=>row.country===null));assert(rows.every(row=>!('proofs'in row)))
})

test('shared player table sorts within the club and preserves its context instead of leaving for the player catalogue',()=>{
  const {default:List}=loadCatalogModule<typeof import('../../../app/components/CatalogPlayerList')>('app/components/CatalogPlayerList.tsx',{'server-only':{}})
  const html=renderToStaticMarkup(createElement(List,{players:[],locale:'en',applied:{membershipContext:'REAL',sort:'overall-desc'},sortHref:sort=>`/en/clubes/test?tab=squad&membershipContext=REAL&sort=${sort}`}))
  assert.match(html,/\/en\/clubes\/test\?tab=squad&amp;membershipContext=REAL&amp;sort=overall-asc/)
  assert.match(html,/sort=wage-desc/);assert.match(html,/sort=contract-desc/)
  assert.doesNotMatch(html,/href="\/en\/jogadores/)
})

test('club table profile links retain the same club return filter as cards',()=>{
  const {default:Squad}=loadCatalogModule<typeof import('../../../app/components/ClubSquad')>('app/components/ClubSquad.tsx',{
    './CatalogViews':{__esModule:true,default:({list}:{list:ReactNode})=>list},
    './ClubExperience':{SquadList:()=>null},
  })
  for(const context of ['GAME','REAL'] as const){
    // Navigation needs the public DTO shape, not private native attributes.
    // REAL mapping avoids loading the native snapshot; both link contexts are tested below.
    const player={...mapDatabasePlayer(catalogPlayer(),'REAL'),transferContext:context}
    const html=renderToStaticMarkup(createElement(Squad,{players:[player],locale:'en',roles:{starters:[],substitutes:[]},applied:{membershipContext:context},catalog:`membershipContext=${context}&currentClub=verified-club`,path:'/en/clubes/test'}))
    assert.match(html,/currentClub%3Dverified-club/)
    assert(html.includes(`membershipContext%3D${context}`))
  }
})
