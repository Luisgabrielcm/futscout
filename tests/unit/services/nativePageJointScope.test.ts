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
function fixture(){
 const events:string[]=[],scopes:unknown[]=[]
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
 })
 return{service,events,scopes,player}
}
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
