import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {competitionGameBrand} from '../../../lib/competitionVisualBindings'
import native from '../../../lib/fc27NativeCompetitionVisuals.json'

const {default:Identity}=loadCatalogModule<typeof import('../../../app/components/CompetitionIdentity')>('app/components/CompetitionIdentity.tsx',{})
const {default:History}=loadCatalogModule<typeof import('../../../app/components/PlayerHistory')>('app/components/PlayerHistory.tsx',{})
const {default:RealHistory}=loadCatalogModule<typeof import('../../../app/components/PlayerRealHistory')>('app/components/PlayerRealHistory.tsx',{})
const {default:Statistics}=loadCatalogModule<typeof import('../../../app/components/PlayerCurrentStatistics')>('app/components/PlayerCurrentStatistics.tsx',{})
const {ClubStandings}=loadCatalogModule<typeof import('../../../app/components/ClubRealCompetition')>('app/components/ClubRealCompetition.tsx',{'./ClubRealCompetition.module.css':{}})
for(const locale of ['pt','en'] as const){
 test(`${locale}: standings colour an exact competition caption without recolouring group or zone labels`,()=>{
  const name='UEFA Europa League'
  const data={season:2026,providerLeagueId:3,fetchedAt:new Date('2026-12-30T12:00:00Z'),groups:[{label:name,rows:[]}]}
  const html=renderToStaticMarkup(createElement(ClubStandings,{locale,data,teamId:null,competitionName:name}))
  assert.match(html,/<caption><span class="competitionName">UEFA Europa League<\/span><\/caption>/)
  const group=renderToStaticMarkup(createElement(ClubStandings,{locale,data:{...data,groups:[{label:'Group A',rows:[]}]},teamId:null,competitionName:name}))
  assert.match(group,/<caption>Group A<\/caption>/);assert.doesNotMatch(group,/competitionName">Group A/)
 })
 test(`${locale}: historical and current competition labels share gold without guessing identities or links`,()=>{
  const name='UEFA European Championship'
  const data={source:'verified-fixture',seasons:[{season:'2025/26',club:'Verified club',competition:name}],trophies:[{competition:name,season:'2025/26',team:'Verified team'}]}
  const html=renderToStaticMarkup(createElement(History,{locale,data}))+renderToStaticMarkup(createElement(RealHistory,{locale,section:'trophies',data}))+renderToStaticMarkup(createElement(Statistics,{locale,data:{source:'verified-fixture',period:'2026',competition:name}}))
  assert.equal((html.match(/class="competitionName">UEFA European Championship<\/span>/g)??[]).length,4)
  assert.doesNotMatch(html,/<a\s|<img\s|sourceHash|rightsStatus/)
  assert.match(html,/Verified club/);assert.match(html,/2025\/26/)
 })
 test(`${locale}: verified competition identity links retain the supplied context and artwork`,()=>{
  const asset=competitionGameBrand(3,2026,'GAME')!
  const href=`/${locale}/clubes/fixture?membershipContext=GAME&tab=standings&competition=3`
  const html=renderToStaticMarkup(createElement(Identity,{locale,name:'UEFA Europa League',asset,href}))
  assert.match(html,/UEFA Europa League/);assert.match(html,/224-2d72f46543aa\.png/)
  assert(html.includes(href.replaceAll('&','&amp;')));assert.equal((html.match(/<a\s/g)??[]).length,1)
  assert.doesNotMatch(html,/rightsStatus|sourceHash|texturePath|sourceTermsUrl/)
 })
 test(`${locale}: unknown images keep the labelled fallback and never invent a link`,()=>{
  const html=renderToStaticMarkup(createElement(Identity,{locale,name:'An unknown competition with a long name'}))
  assert.doesNotMatch(html,/<a\s|src=/);assert.match(html,/An unknown competition/)
 })
}
test('edition and context gates never treat a Real record or a similarly named cup as a Game artwork identity',()=>{
 for(const id of [2,3,848]){assert(competitionGameBrand(id,2026,'GAME'));assert.equal(competitionGameBrand(id,2026,'REAL'),null);assert.equal(competitionGameBrand(id,2025,'GAME'),null)}
 for(const id of [0,999,224,223,556])assert.equal(competitionGameBrand(id,2026,'GAME'),null)
 for(const id of [2,3,848])assert.equal(competitionGameBrand(id,2026,'GAME',true),null,'A registered but unavailable identity must not be bypassed')
})
test('UEFA artwork remains revocable through existing provider and entity controls',()=>{
 const names=['BRAND_ASSET_BLOCKED_PROVIDERS','BRAND_ASSET_BLOCKED_ENTITY_IDS'] as const
 const before=names.map(n=>process.env[n])
 try{process.env.BRAND_ASSET_BLOCKED_PROVIDERS='ea-ratings';assert.equal(competitionGameBrand(3,2026,'GAME'),null)
  delete process.env.BRAND_ASSET_BLOCKED_PROVIDERS;process.env.BRAND_ASSET_BLOCKED_ENTITY_IDS='ea-tournament-224';assert.equal(competitionGameBrand(3,2026,'GAME'),null)
 }finally{names.forEach((n,i)=>{if(before[i]===undefined)delete process.env[n];else process.env[n]=before[i]})}
})
test('every reused native competition image retains its exact approved bytes and PNG content',()=>{
 for(const row of native){const bytes=readFileSync('public'+row.src);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256,row.entityId);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a',row.entityId)}
})
test('competition colour is scoped to the name and preserves branding, results, economic and positional colours',()=>{
 const sheet=readFileSync('app/globals.css','utf8')
 const css=sheet.slice(sheet.indexOf('/* Shared competition identity'),sheet.indexOf('\n* {'))
 assert.match(css,/\.competitionName \{ color: var\(--competition-name-color, var\(--beige\)\)/)
 assert.doesNotMatch(css,/:hover|:focus-visible/,'Competition links must inherit the shared interaction system')
 const interactions=readFileSync('app/interactions.css','utf8')
 assert.match(interactions,/a\[href\]/);assert.match(interactions,/:focus-visible/);assert.match(interactions,/:hover/)
 assert(sheet.startsWith('@import "./interactions.css";'))
 assert.doesNotMatch(css,/filter:|hue-rotate|\.playerPosition|data-outcome|data-zone|pitchOverall/)
 assert.match(readFileSync('app/globals.css','utf8'),/--competition-name-color: var\(--beige\)/)
})
