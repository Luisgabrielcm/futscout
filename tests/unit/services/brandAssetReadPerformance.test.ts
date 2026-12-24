import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import type {AssetReference} from '../../../lib/assetPipeline'
const asset={entityId:'known',identity:{entityType:'club',provider:'ea-ratings',providerEntityId:'1',assetType:'CREST'},storageUrl:'/verified.png'} as AssetReference
function fixture(){
 const queries:unknown[]=[]
 const mod=loadCatalogModule<typeof import('../../../services/brandAssetReadService')>('services/brandAssetReadService.ts',{
  'server-only':{},'../lib/prisma':{prisma:{brandAssetIdentity:{findMany:async(args:unknown)=>{queries.push(args);return[]}}}},
  '../lib/sharedCatalogueVisuals':{publishedGameBrand:(_kind:string,id:string)=>id==='known'?asset:null},
  '../lib/officialGameVisuals':{officialGameClubAsset:()=>null},
 })
 return{mod,queries}
}
test('published Game artwork avoids registry I/O; mixed reads retain unresolved identities',async()=>{
 const {mod,queries}=fixture()
 const known=await mod.getBrandAssetsForEntities({context:'GAME',clubIds:['known']});assert.equal(known.clubs.get('known'),asset);assert.equal(queries.length,0)
 await mod.getBrandAssetsForEntities({context:'GAME',clubIds:['known','unknown']});assert.equal(queries.length,1)
 const query=JSON.stringify(queries[0]);assert(query.includes('unknown'));assert(!query.includes('"in":["known"'))
})
test('Real artwork consults its own registry and never borrows the Game shortcut',async()=>{
 const {mod,queries}=fixture()
 const real=await mod.getBrandAssetsForEntities({context:'REAL',clubIds:['known']});assert.equal(queries.length,1);assert.equal(real.clubs.size,0)
})
