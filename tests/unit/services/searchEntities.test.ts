import assert from 'node:assert/strict'
import test from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {GLOBAL_SEARCH_VERSION} from '../../../lib/globalSearch'
test('entity metadata is versioned, compact and independent of eligible player counts',async()=>{
 const calls:{select:Record<string,unknown>}[]=[],roots:unknown[]=[]
 const reader=loadCatalogModule<typeof import('../../../services/searchEntities.server')>('services/searchEntities.server.ts',{
 'server-only':{},'../lib/prisma':{prisma:{club:{findMany:async(query:{select:Record<string,unknown>})=>{calls.push(query);return[{id:'c',externalId:'32',name:'Leverkusen',slug:'leverkusen',league:{slug:'bundesliga'}}]}},league:{findMany:async(query:{select:Record<string,unknown>})=>{calls.push(query);return[{id:'l',name:'Bundesliga',slug:'bundesliga'}]}}}},
 './publicReadProjection.server':{projectPublicRead:async(kind:string,key:unknown,read:()=>Promise<unknown>)=>{roots.push([kind,key]);return read()}},
 '../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>({edition:'FC27',version:'1202'})},
 })
 const result=await reader.getSearchEntities('REAL','en')
 assert.equal(result.clubs[0].discoverable,true)
 assert.deepEqual(JSON.parse(JSON.stringify(roots)),[['search:entities',[GLOBAL_SEARCH_VERSION,'REAL','en']]])
 assert.deepEqual(Object.keys(calls[0].select).sort(),['externalId','id','league','name','slug'])
 assert.ok(!JSON.stringify(calls).includes('players'))
 assert.ok(!JSON.stringify(result).includes('providerName'))
})
