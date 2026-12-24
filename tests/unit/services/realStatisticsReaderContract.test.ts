import assert from'node:assert/strict';import{test}from'node:test';import path from'node:path';import{loadCatalogModule}from'../../helpers/loadCatalogModule';import{realStatisticDataHash,verifyRealStatisticEvidence}from'../../../lib/realStatisticDigest.server'
import*as statistics from'../../../lib/realStatistics'
import*as market from'../../../lib/economicData/read'
test('real profile reads the full persisted source before verifying expanded metrics',async()=>{
 const stat={id:'',playerId:'fixture',season:2026,apiTeamId:42,apiLeagueId:39,teamName:'Club',competitionName:'League',position:'Midfielder',appearances:1,lineups:1,minutes:90,passes:100,interceptions:2,goals:0,assists:null};stat.id='afstats-v1:1792509215681:278:'+'a'.repeat(64)+':'+realStatisticDataHash(stat)
 const findUnique=async(args:{select:{apiFootballId?:boolean;realLifeStats:{select?:unknown}}})=>{
  assert.equal(args.select.apiFootballId,true,'CACHE_IDENTITY_REQUIRED');assert.equal(args.select.realLifeStats.select,undefined,'A_NARROW_PROJECTION_CANNOT_VERIFY_THE_PERSISTED_DIGEST')
  return{id:'fixture',externalId:'231747',eaImportVisibility:'PUBLIC',slug:'fixture',name:'Fixture',imageUrl:null,nationality:'France',club:null,approvedCurrentClub:null,economicCurrents:[],realLifeStats:[stat]}
 }
 const mod=loadCatalogModule<typeof import('../../../services/playerRealLifeService')>(path.resolve('services/playerRealLifeService.ts'),{
  'server-only':{},react:{cache:(fn:unknown)=>fn},'../lib/prisma':{prisma:{player:{findUnique}}},
  '../lib/realStatisticDigest.server':{verifyRealStatisticEvidence},'../lib/realStatistics':statistics,'../lib/economicData/read':market,
  '../lib/clubContextReadGate':{canReadClubContexts:()=>false},'../lib/jointTransferContexts':{jointReadConfiguration:()=>null},
  './brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map(),leagues:new Map()})}
 })
 const profile=await mod.getPlayerRealLifeBySlug('fixture');assert(profile);assert(profile.statistics);assert.equal(profile.statistics[0].coverage,'partial');assert.equal(profile.statistics[0].observedAt,'2026-10-20T15:13:35.681Z');assert.equal(profile.statistics[0].passes,100);assert.equal(profile.statistics[0].interceptions,2)
})
