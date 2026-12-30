import assert from 'node:assert/strict'
import test from 'node:test'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {resolvePlayerSearch} from '../../../lib/globalSearch'
import {parsePlayerCatalogParams} from '../../../lib/playerCatalogParams'
import * as directoryParams from '../../../lib/directoryCatalogParams'
const entities={clubs:[{id:'b',name:'FC Bayern München',slug:'bayern',aliases:['Bayern Munich'],discoverable:true},{id:'u',name:'Manchester United',slug:'manchester-united',discoverable:true},{id:'hidden',name:'Bayern historic',slug:'historic',discoverable:false}],leagues:[{id:'l',slug:'premier-league',name:'Premier League',discoverable:true}]}
function fixture(){
 const reads:unknown[]=[]
 const service=loadCatalogModule<typeof import('../../../services/globalSearch.server')>('services/globalSearch.server.ts',{
 'server-only':{},'./searchEntities.server':{getSearchEntities:async()=>entities},
 '../lib/directoryCatalogParams':directoryParams,
 './playerService':{resolvePlayerSearchParams:async(input:Parameters<typeof resolvePlayerSearch>[0])=>parsePlayerCatalogParams(resolvePlayerSearch(input,entities)),getPlayers:async(input:unknown,scope:unknown)=>{reads.push({input,scope});return{players:[{id:'1',name:'João Félix',slug:'joao-felix'}]}}},
 './countryService':{getCountries:async()=>[{name:'France',nationalities:['France']}]},
 './brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map(),leagues:new Map()})},
 })
 return{service,reads}
}
test('ambiguous short position/surname suggestions preserve literal names when returning from a profile',async()=>{
 const {service,reads}=fixture(),result=await service.getGlobalSearchSuggestions('Sá','pt','GAME')
 assert.equal(reads.length,1)
 const input=(reads[0] as {input:{search:string;searchKind:string;position?:string}}).input
 assert.equal(input.search,'Sá');assert.equal(input.searchKind,'name');assert.equal(input.position,undefined)
 const item=result.items.find(row=>row.kind==='players');assert.ok(item)
 const query=new URL(item.href,'https://test.invalid').searchParams.get('catalog')!
 assert.equal(new URLSearchParams(query).get('searchKind'),'name')
})
for(const locale of ['pt','en']as const)for(const context of ['GAME','REAL']as const)test(`${locale}/${context}: navigation, structured filters and small typed suggestions share one resolver`,async()=>{
 const {service,reads}=fixture()
 const club=new URL(await service.globalSearchHref('Bayern',locale,context),'https://test.invalid')
 assert.equal(club.pathname,`/${locale}/clubes`);assert.equal(club.searchParams.get('membershipContext'),context)
 const players=new URL(await service.globalSearchHref('Jogadores do Bayern',locale,context),'https://test.invalid')
 assert.equal(players.pathname,`/${locale}/jogadores`);assert.equal(players.searchParams.get('clubSearch'),'bayern')
 const french=new URL(await service.globalSearchHref('frances',locale,context),'https://test.invalid')
 assert.equal(french.searchParams.get('nationality'),'France');assert.equal(french.searchParams.has('search'),false)
 const suggestions=await service.getGlobalSearchSuggestions('Bayern',locale,context)
 assert.equal(reads.length,0);assert.equal(suggestions.items.filter(i=>i.kind==='clubs').length,1)
 assert.ok(suggestions.items.every(i=>i.href.startsWith('/'+locale+'/')))
 assert.ok(suggestions.items.every(i=>Object.keys(i).every(k=>['kind','label','href','image'].includes(k))))
 await service.getGlobalSearchSuggestions('frances',locale,context);assert.equal(reads.length,0)
 await service.getGlobalSearchSuggestions('Joao',locale,context)
 assert.deepEqual(JSON.parse(JSON.stringify(reads)),JSON.parse(JSON.stringify([{input:{...parsePlayerCatalogParams({}),membershipContext:context,economicContext:undefined,search:'Joao',searchKind:'name',sort:'relevance',pageSize:4},scope:{publicSearch:true,locale,skipEconomics:true}}])))
})
test('suggestion API validates inputs and rejects a source change across a read',async()=>{
 let calls=0,after='a'.repeat(64)
 const route=loadCatalogModule<typeof import('../../../app/api/search/suggestions/route')>('app/api/search/suggestions/route.ts',{
 '../../../../services/globalSearch.server':{getGlobalSearchSuggestions:async()=>{calls++;return{items:[],page:1,totalPages:1}}},
 '../../../../services/publicReadProjection.server':{publicReadVersion:async()=>'a'.repeat(64),currentPublicReadRevision:async()=>({token:after})},
 },{Request,Response,URL})
 const request=(q:string)=>new Request('https://test.invalid/api/search/suggestions?locale=pt&context=GAME&'+q)
 assert.equal((await route.GET(request('q=ab&page=-1'))).status,400);assert.equal(calls,0)
 assert.equal((await route.GET(request('q=ab&version='+'b'.repeat(64)))).status,409);assert.equal(calls,0)
 const good=await route.GET(request('q=ab&version='+'a'.repeat(64)));assert.equal(good.status,200)
 assert.equal(good.headers.get('Vercel-CDN-Cache-Control'),'public, s-maxage=86400')
 after='b'.repeat(64)
 const stale=await route.GET(request('q=ab'));assert.equal(stale.status,409)
 assert.equal(stale.headers.get('Cache-Control'),'private, no-store')
})

for(const locale of ['pt','en'] as const)for(const context of ['GAME','REAL'] as const)test(`${locale}/${context}: competition suggestions resolve only the visible page in one asset batch`,async()=>{
 const batches:unknown[]=[]
 const logo={identity:{entityType:'league',provider:'fixture',providerEntityId:'39',assetType:'LOGO'},entityId:'l',sourceUrl:'/leagues/verified.svg',version:1,fetchedAt:'2026-12-01T00:00:00Z',rightsStatus:'APPROVED',displayPolicy:'DISPLAY_ALLOWED',status:'ACTIVE'}
 const service=loadCatalogModule<typeof import('../../../services/globalSearch.server')>('services/globalSearch.server.ts',{
  'server-only':{},'./searchEntities.server':{getSearchEntities:async()=>entities},'../lib/directoryCatalogParams':directoryParams,
  './playerService':{resolvePlayerSearchParams:async(input:Parameters<typeof resolvePlayerSearch>[0])=>parsePlayerCatalogParams(resolvePlayerSearch(input,entities)),getPlayers:async()=>{throw Error('NO_PLAYER_SCAN_FOR_COMPETITION')}},
  './countryService':{getCountries:async()=>[]},
  './brandAssetReadService':{getBrandAssetsForEntities:async(input:unknown)=>{batches.push(input);return{clubs:new Map(),leagues:new Map([['l',logo]])}}},
 })
 const result=await service.getGlobalSearchSuggestions('Premier',locale,context)
 assert.deepEqual(JSON.parse(JSON.stringify(batches)),[{context,clubIds:[],leagueIds:['l']}])
 const item=result.items.find(i=>i.kind==='leagues')!;assert(item);assert.equal(item.image,'/leagues/verified.svg')
 assert.equal(item.href,`/${locale}/ligas/premier-league?membershipContext=${context}`)
 assert.deepEqual(Object.keys(item).sort(),['href','image','kind','label'])
})
