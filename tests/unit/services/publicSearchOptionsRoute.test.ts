import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

test('lazy option CDN responses bind context and reject source changes before assigning a cache key',async()=>{
  const first='a'.repeat(64);let after:string|null=first,reads=0
  const {GET}=loadCatalogModule<typeof import('../../../app/api/catalog/options/route')>('app/api/catalog/options/route.ts',{
    '../../../../services/publicReadProjection.server':{publicReadVersion:async()=>first,currentPublicReadRevision:async()=>after?{token:after}:null},
    '../../../../services/playerSearchOptions.server':{getSearchOptionPage:async()=>{reads++;return {items:[],page:1,totalPages:1,total:0}}},
  },{Request,Response,URL})
  const get=(context:string,version=first)=>GET(new Request('https://futscout.invalid/api/catalog/options?context='+context+'&kind=clubs&version='+version))
  const game=await get('GAME'),real=await get('REAL')
  assert.equal(game.status,200);assert.equal(real.status,200)
  assert.notEqual(game.headers.get('etag'),real.headers.get('etag'))
  assert.match(game.headers.get('vercel-cdn-cache-control')!,/s-maxage/)
  after='b'.repeat(64)
  const changed=await get('GAME');assert.equal(changed.status,409);assert.match(changed.headers.get('cache-control')!,/no-store/)
  assert.equal((await changed.json()).revision,after)
  after=null;assert.equal((await get('GAME')).status,409)
  assert.equal((await get('GAME','latest')).status,400);assert.equal(reads,4)
})
