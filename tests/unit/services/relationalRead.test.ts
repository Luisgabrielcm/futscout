import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

test('concurrent public reads share one lazy client and the supplied existing adapter',async()=>{
  const adapter={},pool={};let creates=0
  class Client {constructor(options:{adapter:unknown}){assert.equal(options.adapter,adapter);creates++}}
  const reader=loadCatalogModule<typeof import('../../../services/relationalRead.server')>('services/relationalRead.server.ts',{
    'server-only':{},'../lib/prisma':{joinedPublicReadAdapter:()=>({pool,adapter})},'../app/generated/prismaJoined/client':{PrismaClient:Client},
  })
  const values=await Promise.all(Array.from({length:20},()=>reader.relationalReadClient()))
  assert(values.every(v=>v===values[0]));assert.equal(creates,1)
})
test('an unrecognized destination cannot construct a new client or physical pool',async()=>{
  const reader=loadCatalogModule<typeof import('../../../services/relationalRead.server')>('services/relationalRead.server.ts',{
    'server-only':{},'../lib/prisma':{joinedPublicReadAdapter:()=>undefined},'../app/generated/prismaJoined/client':{PrismaClient:class{constructor(){throw Error('UNEXPECTED_NEW_POOL')}}},
  })
  assert.equal(await reader.relationalReadClient(),undefined)
})
