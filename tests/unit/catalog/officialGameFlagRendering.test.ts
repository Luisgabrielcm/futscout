import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import * as flags from '../../../lib/officialGameFlags'
const {default:CountryFlag}=loadCatalogModule<typeof import('../../../app/components/CountryFlag')>('app/components/CountryFlag.tsx',{
 '../../lib/officialGameFlags':flags,'./PlayerImage':({src,alt}:{src:string;alt:string})=>createElement('img',{src,alt}),
})
test('correct existing Vietnam and Sudan flags remain in PT and EN while native variants are available',()=>{
 for(const locale of ['pt','en'] as const)for(const [country,id] of [['Vietnam','192'],['Sudan','141']]){
  assert.equal(flags.officialGameFlag(country),'/ea-fc27/flags/'+id+'.png')
  const original='/flags/'+(id==='192'?'vn':'sd')+'.svg'
  const game=renderToStaticMarkup(createElement(CountryFlag,{country,locale,game:true}));assert(game.includes(original))
  const real=renderToStaticMarkup(createElement(CountryFlag,{country,locale,game:false}));assert(real.includes(original));assert(!real.includes('/ea-fc27/flags/'+id+'.png'))
 }
})

test('Chinese Taipei sporting representation is exact and Game-only in PT and EN',()=>{for(const locale of ['pt','en'] as const){const game=renderToStaticMarkup(createElement(CountryFlag,{country:'Chinese Taipei',locale,game:true}));assert(game.includes('/game-flags/chinese-taipei-sporting.svg'));const real=renderToStaticMarkup(createElement(CountryFlag,{country:'Chinese Taipei',locale,game:false}));assert(!real.includes('/game-flags/chinese-taipei-sporting.svg'));}for(const name of ['Taipei Chinesa','Taipé Chinesa'])assert.equal(flags.officialGameFlag(name),'/game-flags/chinese-taipei-sporting.svg');for(const name of ['China','Taiwan'])assert.notEqual(flags.officialGameFlag(name),'/game-flags/chinese-taipei-sporting.svg');})
