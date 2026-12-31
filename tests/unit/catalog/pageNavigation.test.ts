import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement, type ReactNode} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import * as React from 'react'
import {readFileSync} from 'node:fs'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

for(const locale of ['pt','en'] as const){
 function render(path:string,query='',lists:unknown[]=[],squads:unknown[]=[]){
  const navigationModule=loadCatalogModule<typeof import('../../../app/components/PageNavigation')>('app/components/PageNavigation.tsx',{
   react:React,'next/navigation':{usePathname:()=>path,useSearchParams:()=>new URLSearchParams(query),useRouter:()=>({back(){},replace(){}})},
   './PageNavigation.module.css':{},'./useScoutWorkspace':{useFavoriteLists:()=>lists,useSquads:()=>squads},
  })
  return renderToStaticMarkup(createElement(navigationModule.default,{locale} as {locale:'pt'|'en';children:ReactNode},createElement('main',null,createElement('h1',null,'Content'))))
 }
 test(`${locale}: every internal route gets one secondary Back and semantic Home; home has no redundant controls`,()=>{
  const html=render(`/${locale}/jogadores/example`)
  assert.equal((html.match(/aria-label="(?:Navegação da página|Page navigation)"/g)||[]).length,1)
  assert.match(html,/dsButton-secondary/);assert(html.includes(locale==='pt'?'Voltar':'Back'))
  assert(html.includes(`href="/${locale}"`));assert.match(html,/<svg[^>]*aria-hidden="true"/)
  assert.match(html,/aria-current="page"/)
  assert(!render(`/${locale}`).includes('dsButton-secondary'))
 })
 test(`${locale}: personal list and squad breadcrumbs use only the current stored identity`,()=>{
  const list=render(`/${locale}/favoritos`,'context=GAME&list=verified',[{id:'verified',name:'My targets'}])
  assert.match(list,/My targets/);assert(list.includes(`href="/${locale}/favoritos?context=GAME"`))
  const squad=render(`/${locale}/elencos`,'context=GAME&squad=verified',[],[{id:'verified',name:'My squad'}])
  assert.match(squad,/My squad/)
  assert(!render(`/${locale}/favoritos`,'list=unknown',[{id:'verified',name:'Private other list'}]).includes('Private other list'))
 })
}
test('layout owns navigation automatically; styles reuse tokens and the History adapter never clears personal storage',()=>{
 const layout=readFileSync('app/[locale]/layout.tsx','utf8'),css=readFileSync('app/components/PageNavigation.module.css','utf8'),store=readFileSync('app/components/internalNavigationStore.ts','utf8')
 assert.match(layout,/<PageNavigationScope locale=\{locale\}>\{children\}<\/PageNavigationScope>/)
 assert.match(css,/var\(--ds-link\)/);assert.doesNotMatch(css,/#(?:[0-9a-f]{3,8})\b|:hover|:focus/i)
 assert.doesNotMatch(store,/\.clear\(|removeItem\(|localStorage\.setItem|history\.length/)
})
