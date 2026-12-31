import assert from 'node:assert/strict'
import test from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

for(const locale of ['pt','en'] as const)test(`${locale}: memberships contain only current links and disappear after removal`,()=>{
 let lists=[{id:'first',name:'First & safe',players:[] as string[]},{id:'other',name:'Not a member',players:['another-player']}]
 const {default:Menu}=loadCatalogModule<typeof import('../../../app/components/PlayerListMemberships')>('app/components/PlayerListMemberships.tsx',{'./useScoutWorkspace':{useFavoriteLists:()=>lists}})
 const html=()=>renderToStaticMarkup(createElement(Menu,{locale,slug:'fixture-player'}))
 assert.equal(html(),'')
 lists[0].players.push('fixture-player')
 assert(html().includes(locale==='pt'?'Listas':'Lists'));assert(html().includes('First &amp; safe'));assert(!html().includes('Not a member'))
 const urls=()=>[...html().matchAll(/href="([^"]+)"/g)].map(([,value])=>new URL(value.replaceAll('&amp;','&'),'https://fixture.invalid'))
 assert.equal(urls().length,1);assert.equal(urls()[0].pathname,`/${locale}/favoritos`);assert.equal(urls()[0].searchParams.get('list'),'first');assert.equal(urls()[0].searchParams.get('players'),'fixture-player')
 lists.push({id:'second',name:'Second',players:['fixture-player']});assert.equal(urls().length,2)
 lists=lists.filter(x=>x.id!=='first');assert.equal(urls().length,1);assert.equal(urls()[0].searchParams.get('list'),'second')
 lists=[];assert.equal(html(),'')
})
