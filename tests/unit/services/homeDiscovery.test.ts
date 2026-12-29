import test from 'node:test'
import assert from 'node:assert/strict'
import {challengeLabel,HOME_SHORTCUTS,homeRankingPlayer} from '../../../lib/homeDiscovery'
import {publicCompilationRootKinds} from '../../../lib/publicReadCompilation'
import {parsePlayerCatalogParams,playerCatalogQuery} from '../../../lib/playerCatalogParams'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import * as home from '../../../lib/homeDiscovery'

test('every home shortcut round-trips through the shared parser in Game',()=>{
  for(const item of HOME_SHORTCUTS){const q=playerCatalogQuery(item.filters),parsed=parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(q)));assert.equal(parsed.membershipContext,'GAME');for(const [key,value]of Object.entries(item.filters))assert.equal(parsed[key as keyof typeof parsed],value)}
})
test('publication prepares and requires the complete Game home without replacing existing projection gates',()=>{
 const before=publicCompilationRootKinds([{kind:'directory',context:'GAME',locale:'pt',section:'featured'}])
 assert.equal(before.has('players:featured'),true)
 assert.equal(before.has('home:discovery'),true)
 assert.equal(publicCompilationRootKinds([{kind:'directory',context:'REAL',locale:'en',section:'featured'}]).has('home:discovery'),false)
})
test('promotion challenge follows the observed lower-tier league, without inventing a relegation',()=>{
 assert.equal(challengeLabel('promote','Bundesliga 2'),'promote');assert.equal(challengeLabel('promote','2. Bundesliga'),'promote')
 assert.equal(challengeLabel('promote','Bundesliga'),'compete');assert.equal(challengeLabel('develop','Eredivisie'),'develop')
})
test('home reads bounded shared rankings, reconciles native clubs and caches unchanged inputs',async()=>{
 const calls:{sort:string;size:number}[]=[],stored=new Map<string,unknown>()
 let revision='home-a'
 const player={id:'p1',slug:'native-player',name:'Native Player',image:undefined,baseOverall:80,potential:85,marketValue:null,club:null}
 const clubs=[{id:'c243',externalId:'243',name:'Native Club',slug:'native-club',imageUrl:null,league:{id:'l13',name:'Native league',slug:'native-league'}}]
 const service=loadCatalogModule<typeof import('../../../services/homeDiscovery.server')>('services/homeDiscovery.server.ts',{
  'server-only':{},react:{cache:(fn:unknown)=>fn},
  './publicReadProjection.server':{projectPublicRead:async(kind:string,args:unknown,fn:()=>Promise<unknown>)=>{assert.equal(kind,'home:discovery');const k=JSON.stringify([revision,args]);if(!stored.has(k))stored.set(k,await fn());return stored.get(k)}},
  '../lib/prismaReadOnly':{readCatalogueQuery:(fn:()=>Promise<unknown>)=>fn()},
  '../lib/sharedCatalogueVisuals':{displayCatalogueClubName:(club:{name:string})=>club.name},
  '../lib/gameCareerClubDirectory':{gameCareerClubIds:()=>['243'],gameCareerLeagues:()=>[]},
  '../lib/homeDiscovery':home,'./playerService':{getPlayers:async(p:{sort:string;pageSize:number;membershipContext:string})=>{assert.equal(p.membershipContext,'GAME');assert.equal(p.pageSize,4);calls.push({sort:p.sort,size:p.pageSize});return{players:[player],total:1}}},
  '../lib/selectedEaCatalog.server':{selectedEaCatalog:()=>({players:{'1':{available:true,club:{eaId:'243'}},'2':{available:false,club:{eaId:'11'}}}})},
  '../lib/prisma':{prisma:{club:{findMany:async(args:{where:{externalId:{in:string[]}};take:number})=>{assert.deepEqual(Array.from(args.where.externalId.in),['243']);assert.equal(args.take,1);return clubs}},league:{findMany:async()=>[]}}},
  './brandAssetReadService':{getBrandAssetsForEntities:async()=>({clubs:new Map(),leagues:new Map()})},
 })
 const first=await service.getHomeDiscovery('pt');assert.equal(first.featured[0].name,'Native Player');assert.equal(first.clubs.length,1);assert.equal(first.challenges.length,0);assert.equal(first.rankings.market.length,0)
 await service.getHomeDiscovery('pt');assert.equal(calls.length,3)
 revision='home-b';await service.getHomeDiscovery('pt');assert.equal(calls.length,6)
 assert.deepEqual(homeRankingPlayer(player as Parameters<typeof homeRankingPlayer>[0]).marketValue,null)
})
