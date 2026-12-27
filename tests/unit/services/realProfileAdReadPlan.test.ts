import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

for(const locale of ['pt','en'] as const)test(`${locale}: Real profile preserves transfers and replaces alternatives without selection queries`,async()=>{
 let profiles=0,alternatives=0,selections=0,slots=0
 const marker=(label:string)=>function Marker(){return createElement('p',null,label)}
 const {default:Page}=loadCatalogModule<typeof import('../../../app/[locale]/jogadores/[slug]/vida-real/page')>('app/[locale]/jogadores/[slug]/vida-real/page.tsx',{
  'next/navigation':{notFound:()=>{throw Error('NOT_FOUND')}},
  '../../../../../services/playerRealLifeService':{getPlayerRealLifeBySlug:async()=>{profiles++;return{id:'profile',slug:'fixture',name:'Fixture',imageUrl:null,statistics:[]}}},
  '../../../../../services/playerSelectionService':{getContextualSelectedPlayers:async()=>{selections++;throw Error('UNEXPECTED_SELECTION_QUERY')}},
  '../../../../../services/playerAlternatives.server':{getPlayerAlternatives:async()=>{alternatives++;throw Error('UNEXPECTED_ALTERNATIVES_QUERY')}},
  '../../../../components/RealPlayerAlternatives':()=>{alternatives++;throw Error('REMOVED_SECTION_CALLED')},
  '../../../../components/PlayerPublishedEconomics':async()=>null,
  '../../../../components/PlayerRealLifeHeader':marker('PROFILE_HEADER'),
  '../../../../components/PlayerRealTeams':marker('TEAMS'),
  '../../../../components/PlayerSeasonStatistics':marker('STATISTICS'),
  '../../../../components/PlayerActions':marker('PRESERVED_ACTIONS'),
  '../../../../components/PlayerRealHistory':({section}:{section:string})=>createElement('section',{'data-section':section},section),
  '../../../../components/ProfileAdSlot':({slot,layout,locale:language}:{slot:string;layout:string;locale:string})=>{slots++;assert.equal(slot,'analysis');assert.equal(layout,'horizontal');assert.equal(language,locale);return null},
 })
 const html=renderToStaticMarkup(await Page({params:Promise.resolve({slug:'fixture',locale}),searchParams:Promise.resolve({catalog:'membershipContext=REAL'})}))
 assert.equal(profiles,1);assert.equal(alternatives,0);assert.equal(selections,0);assert.equal(slots,1)
 for(const content of ['PROFILE_HEADER','TEAMS','STATISTICS','PRESERVED_ACTIONS','data-section="transfers"','data-section="trophies"'])assert(html.includes(content))
 assert.doesNotMatch(html,/comparisonAlternatives|id="alternatives"|Alternativas de jogadores|Player alternatives|profileAdvertisement/)
 assert(html.includes('/vida-real'))
})

test('Game and comparison retain their existing alternatives entry points',()=>{
 const game=readFileSync('app/[locale]/jogadores/[slug]/page.tsx','utf8')
 const compare=readFileSync('app/[locale]/comparar/page.tsx','utf8')
 assert.match(game,/<PlayerAlternatives locale=/)
 assert.match(compare,/<PlayerAlternatives reference=/)
})
