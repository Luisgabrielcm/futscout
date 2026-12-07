import assert from 'node:assert/strict'
import {test} from 'node:test'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {playStylePresentation, type PlayStyleAvailability} from '../../../lib/playStyleAvailability'
import type {Player} from '../../../types/player'
import {matchesVisualAbsencePattern} from '../../../lib/playStyleVisualPattern'

test('visual rule is bounded to ten exact vectors, zero other fields and the proven baseline',()=>{
  const raw={trait1:0,trait2:256,icontrait1:0,icontrait2:0}
  for(const trait2 of [256,512,2048,4096,768,2560,4608,6144,4864,6656])assert(matchesVisualAbsencePattern({...raw,trait2},'FC27','1199'))
  for(const trait2 of [0,1,257,1024,2304,6912,-1,NaN,256.5])assert(!matchesVisualAbsencePattern({...raw,trait2},'FC27','1199'))
  for(const field of ['trait1','icontrait1','icontrait2'])assert(!matchesVisualAbsencePattern({...raw,[field]:1},'FC27','1199'))
  assert(!matchesVisualAbsencePattern(raw,'FC26','1199'));assert(!matchesVisualAbsencePattern(raw,'FC27','1200'))
})

function reader(enabled=true,badHash=false,override:Record<string,unknown>={}){
  let reads=0
  const data={edition:'FC27',rosterVersion:'1199',rows:Array.from({length:11224},(_,i)=>({eaId:String(i+1),birthDate:'2000-01-01',basis:i===0?'USER_CONFIRMED_VISUAL':'ZERO_FLAGS_1199',...(i===0?override:{})}))},bytes=Buffer.from(JSON.stringify(data)),hash=createHash('sha256').update(bytes).digest('hex')
  const service=loadCatalogModule<typeof import('../../../services/playStyleAvailabilityRead.server')>('services/playStyleAvailabilityRead.server.ts',{'server-only':{},'node:fs':{statSync:()=>({isFile:()=>true,size:bytes.length}),readFileSync:()=>{reads++;return bytes}},'node:path':path,'node:crypto':{createHash}},{process:{cwd:()=>path.resolve('isolated'),env:{FUTSCOUT_PLAYSTYLE_STATE_ENABLED:enabled?'1':'0',FUTSCOUT_PLAYSTYLE_STATE_SHA256:badHash?'0'.repeat(64):hash}}})
  return{service,reads:()=>reads}
}
test('three presentation states preserve identified styles and never infer absence from an empty array',()=>{
  for(const locale of ['pt','en'] as const){
    assert.equal(playStylePresentation(true,{status:'NONE_CONFIRMED',basis:'USER_CONFIRMED_VISUAL'},locale).status,'IDENTIFIED')
    assert.equal(playStylePresentation(false,undefined,locale).status,'UNKNOWN')
    assert.equal(playStylePresentation(false,{status:'UNKNOWN'},locale).status,'UNKNOWN')
    assert.equal(playStylePresentation(false,{status:'NONE_INFERRED',basis:'VISUAL_PATTERN_1199'},locale).status,'NONE_INFERRED')
    assert.equal(playStylePresentation(true,{status:'NONE_INFERRED',basis:'VISUAL_PATTERN_1199'},locale).status,'IDENTIFIED')
    assert.equal(playStylePresentation(false,{status:'NONE_INFERRED'},locale).status,'UNKNOWN')
    assert.equal(playStylePresentation(false,{status:'NONE_CONFIRMED',basis:'ZERO_FLAGS_1199'},locale).status,'NONE_CONFIRMED')
    assert(playStylePresentation(false,{status:'NONE_CONFIRMED',basis:'USER_CONFIRMED_VISUAL'},locale).text.includes(locale==='pt'?'pelo usuário':'by the user'))
  }
})
test('Game evidence requires enabled policy, exact file hash, EA ID and canonical birth; Real reads nothing',()=>{
  const player={externalId:'1',dateOfBirth:new Date('2000-01-01')},f=reader()
  assert.equal(f.service.readPlayStyleAvailability(player)?.basis,'USER_CONFIRMED_VISUAL')
  assert.equal(f.service.readPlayStyleAvailability({...player,externalId:'2'})?.basis,'ZERO_FLAGS_1199')
  assert.equal(f.service.readPlayStyleAvailability({...player,dateOfBirth:new Date('2001-01-01')})?.status,'UNKNOWN')
  assert.equal(f.service.readPlayStyleAvailability({...player,externalId:'999999'})?.status,'UNKNOWN')
  assert.equal(f.reads(),1)
  for(const g of [reader(false),reader(true,true),reader(true,false,{basis:'GUESSED_INTERNAL_TRAIT'})])assert.equal(g.service.readPlayStyleAvailability(player)?.status,'UNKNOWN')
  const real=reader();assert.equal(real.service.readPlayStyleAvailability(player,'REAL'),undefined);assert.equal(real.reads(),0)
  assert.equal(reader(true,false,{basis:'UNKNOWN'}).service.readPlayStyleAvailability(player)?.status,'UNKNOWN')
  const inferred=reader(true,false,{basis:'VISUAL_PATTERN_1199'}).service.readPlayStyleAvailability(player)
  assert.equal(inferred?.status,'NONE_INFERRED');assert.equal(inferred?.basis,'VISUAL_PATTERN_1199')
})
test('profile distinguishes named normal/Plus, zero source flags, visual absence and unknown in PT/EN',()=>{
  const component=loadCatalogModule<typeof import('../../../app/components/PlayerPlayStyles')>('app/components/PlayerPlayStyles.tsx',{'./PlayStyleIcon':()=>null,'next/link':({children}:{children:React.ReactNode})=>children})
  for(const locale of ['pt','en'] as const){
    for(const availability of [undefined,{status:'UNKNOWN'} as PlayStyleAvailability,{status:'NONE_INFERRED',basis:'VISUAL_PATTERN_1199'} as PlayStyleAvailability,{status:'NONE_CONFIRMED',basis:'USER_CONFIRMED_VISUAL'} as PlayStyleAvailability,{status:'NONE_CONFIRMED',basis:'ZERO_FLAGS_1199'} as PlayStyleAvailability]){
      const player={playStyles:[],playStyleAvailability:availability} as unknown as Player,html=renderToStaticMarkup(createElement(component.default,{locale,player}))
      assert(html.includes(playStylePresentation(false,availability,locale).text))
    }
    const player={playStyles:[{id:'anticipate',name:'Anticipate',level:'plus'}],playStyleAvailability:{status:'NONE_CONFIRMED',basis:'ZERO_FLAGS_1199'}} as unknown as Player
    const named=renderToStaticMarkup(createElement(component.default,{locale,player}));assert.match(named,/PlayStyle\+/);assert(named.includes(playStylePresentation(true,undefined,locale).text));assert.doesNotMatch(named,/Sem PlayStyles|No PlayStyles recorded/)
  }
})
