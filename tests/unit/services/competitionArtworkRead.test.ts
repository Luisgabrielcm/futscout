import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

for(const status of [null,'VERIFIED','BLOCKED','REVIEW_REQUIRED'] as const)test(`competition artwork: ${status??'unregistered'} registry identity retains its rights boundary`,async()=>{
 const club={id:'fixture',slug:'fixture',apiFootballId:50,externalId:'1',leagueId:'local39',eaImportVisibility:'PUBLIC'}
 const primary={publicationId:'publication',clubBinding:club,members:[],providerLeagueId:39,providerTeamId:50,season:2026,league:{id:'local39',name:'Premier League'},fixtures:[],groups:[],fetchedAt:new Date('2026-12-30'),edition:'2026/27'}
 let assetReads=0,identityFilter:unknown
 const tx={club:{findUnique:async()=>club},$queryRaw:async()=>[{table:'ClubRealSeasonCurrent'}]}
 const service=loadCatalogModule<typeof import('../../../services/clubRealSeasonRead.server')>('services/clubRealSeasonRead.server.ts',{
  'server-only':{},'../lib/prisma':{prisma:{$transaction:async(fn:(value:typeof tx)=>unknown)=>fn(tx),club:{findMany:async()=>[]},brandAssetIdentity:{findMany:async(input:unknown)=>{identityFilter=input;return status?[{entityType:'LEAGUE',entityId:'registered3',providerEntityId:'3',status}]:[]}}}},
  './publicReadProjection.server':{projectPublicRead:(_kind:string,_args:unknown,compute:()=>unknown)=>compute(),publicReadTemporalDeadline:()=>undefined},
  '../lib/clubRealTeamIdentity':{hasRealTeamAdmission:()=>false,realTeamProviderId:()=>50},
  '../lib/clubCompetitionIdentity':{realCompetitionLeagueForClub:()=>club.leagueId},
  './clubCompetitionProjection':{readPublishedClubCompetition:async()=>primary,missingClubCompetitionTable:()=>false},
  './clubRealSeasonProjection':{readClubRealSeason:async()=>[{providerLeagueId:3,season:2026,name:'UEFA Europa League',type:'Cup',edition:'2026/27',snapshotId:'fixture',withheld:0,fetchedAt:new Date('2026-12-30'),fixtures:[]}]},
  './brandAssetReadService':{getBrandAssetsForEntities:async()=>{assetReads++;return{clubs:new Map(),leagues:new Map()}}},
 })
 const result=await service.getClubRealCompetitions(club.leagueId,club.id,club.apiFootballId,'GAME')
 const europa=result.competitions.find(c=>c.providerLeagueId===3)!
 assert(europa);assert.equal(assetReads,1)
 assert.equal(Boolean(europa.competitionAsset),status===null)
 const query=JSON.parse(JSON.stringify(identityFilter))
 assert.equal(query.where.status,undefined)
 assert.equal(query.where.OR.find((r:{entityType:string})=>r.entityType==='CLUB').status,'VERIFIED')
 assert.equal(query.where.OR.find((r:{entityType:string})=>r.entityType==='LEAGUE').status,undefined)
})
