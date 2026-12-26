import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Prisma} from '../../../app/generated/prisma/client'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {catalogPlayer} from '../../fixtures/catalogPlayer'
import * as mapper from '../../../mappers/mapDatabasePlayer'
import * as order from '../../../lib/playerCatalogOrder'
import * as jointCatalog from '../../../lib/jointTransferCatalog'
import {fc27ReleaseGate} from '../../../lib/fc27Economics'
import {readCatalogueQuery} from '../../../lib/prismaReadOnly'
import type {GetPlayersParams} from '../../../lib/playerCatalogParams'
function fixture(projectCache=false){
 const events:string[]=[],scopes:unknown[]=[]
 const projections=new Map<string,Promise<unknown>>()
 const player=catalogPlayer()
 const service=loadCatalogModule<typeof import('../../../services/playerService')>('services/playerService.ts',{
  'server-only':{},'../lib/prisma':{prisma:{$queryRaw:async()=>{events.push('page');return[{id:player.id,total:1}]},player:{findMany:async()=>{events.push('rows');return[player]}}}},
  '../mappers/mapDatabasePlayer':mapper,'../lib/playerCatalogOrder':order,
  '../lib/jointTransferCatalog':jointCatalog,
  '../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>({players:{}}),selectedEaPlayer:()=>null,selectedRosterMembership:()=>undefined},
  '../lib/jointTransferContexts':{jointReadConfiguration:()=>({source:'INLINE'})},
  './clubMembershipCatalog.server':{readDirectoryJointSelections:async()=>{events.push('directory');return new Map()}},
  './jointTransferRead.server':{readJointTransferSelections:async(ids:unknown)=>{events.push('scoped');scopes.push(ids);return new Map()}},
  '../lib/futscoutPotential/catalog':{readCatalogueQuery,potentialPageSql:()=>Prisma.sql`SELECT id,total FROM fixture_page`},
  '../lib/fc27Economics':{FC27_POLICY:fc27ReleaseGate(false),fc27PublicationReady:()=>false},
  './brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map(),leagues:new Map()})},
  ...(projectCache?{'./publicReadProjection.server':{
   publicRootProofScope:()=>false,
   projectPublicRead:(kind:string,args:unknown,compute:()=>Promise<unknown>)=>{
    const key=kind+JSON.stringify(args);if(!projections.has(key))projections.set(key,compute());return projections.get(key)
   },
  }}:{}),
 })
 return{service,events,scopes,player}
}

test('cached public Real search cannot change the eligibility of an internal reader, in either call order',async()=>{
 for(const publicFirst of [true,false]){
  const f=fixture(true)
  const first=await f.service.getPlayers({membershipContext:'REAL'},{publicSearch:publicFirst})
  const second=await f.service.getPlayers({membershipContext:'REAL'},{publicSearch:!publicFirst})
  const published=publicFirst?first:second,internal=publicFirst?second:first
  assert.equal(published.players.length,1,'The public reader includes independently approved Real memberships')
  assert.equal(internal.players.length,0,'The internal reader must not inherit a different membership scope')
 }
})
test('ordinary native search authenticates joint bodies only for its indexed page, preserving total and player data',async()=>{
 const f=fixture(),page=await f.service.getPlayers({membershipContext:'GAME',position:'MC',search:'teste'},{publicSearch:true})
 assert.deepEqual(f.events,['page','rows','scoped'])
 assert.deepEqual(JSON.parse(JSON.stringify(f.scopes)),[[f.player.externalId]])
 assert.equal(page.total,1);assert.equal(page.players[0].id,f.player.id);assert.equal(page.players[0].name,f.player.name)
})
test('membership-sensitive and Real searches retain the complete authenticated membership reader',async()=>{
 for(const params of [{membershipContext:'GAME',clubState:'LOAN'},{membershipContext:'GAME',parentClub:'parent'},{membershipContext:'GAME',nationalTeam:'1335'},{membershipContext:'REAL'}] as GetPlayersParams[]){
  const f=fixture();await f.service.getPlayers(params,{publicSearch:true})
  assert.equal(f.events[0],'directory',JSON.stringify(params));assert.equal(f.scopes.length,0)
 }
})

test('featured cards start independent published economics before brand assets finish, preserving identity',async()=>{
 const player=catalogPlayer();let releaseAssets!:()=>void,started!:()=>void,calls=0
 const assetsPending=new Promise<void>(resolve=>{releaseAssets=resolve})
 const economicsStarted=new Promise<void>(resolve=>{started=resolve})
 const service=loadCatalogModule<typeof import('../../../services/playerService')>('services/playerService.ts',{
  'server-only':{},'../lib/prisma':{prisma:{$queryRaw:async()=>++calls===1?[{ids:[player.id]}]:[],player:{findMany:async()=>[player]}}},
  '../mappers/mapDatabasePlayer':mapper,'../lib/playerCatalogOrder':order,'../lib/jointTransferCatalog':jointCatalog,
  '../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>null,selectedEaPlayer:()=>null,selectedRosterMembership:()=>undefined},
  '../lib/jointTransferContexts':{jointReadConfiguration:()=>null},
  '../lib/futscoutPotential/catalog':{featuredPlayerIdsSql:()=>Prisma.sql`SELECT ids FROM fixture`,potentialPageSql:()=>Prisma.sql`SELECT id FROM fixture`},
  '../lib/fc27Economics':{FC27_POLICY:fc27ReleaseGate(true),fc27PublicationReady:()=>true},
  '../lib/fc27PublicProjection':{projectFC27PublicEconomics:()=>({cells:{}})},
  './fc27EconomicRead.server':{readPublishedFC27EconomicBatch:async(_db:unknown,ids:string[],context:string)=>{
    assert.equal(context,'GAME');assert(ids.includes(player.id));started();return new Map()
  }},
  './brandAssetReadService':{getBrandAssetsForEntities:async()=>{await assetsPending;return{clubs:new Map(),leagues:new Map()}}},
 })
 const pending=service.getFeaturedPlayers('pt')
 let timer:ReturnType<typeof setTimeout>|undefined
 try{await Promise.race([economicsStarted,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('SERIAL_ECONOMIC_READ')),1000)})])}
 finally{if(timer)clearTimeout(timer);releaseAssets()}
 const rows=await pending;assert.equal(rows[0].id,player.id);assert.equal(rows[0].name,player.name)
})
