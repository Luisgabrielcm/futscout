import assert from 'node:assert/strict'
import {test} from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'
import {squadSlots} from '../../../lib/squadBuilder'

const {default:Pitch}=loadCatalogModule<typeof import('../../../app/components/TacticalPitch')>('app/components/TacticalPitch.tsx',{})
const {default:Card}=loadCatalogModule<typeof import('../../../app/components/TacticalPlayerCard')>('app/components/TacticalPlayerCard.tsx',{})
for(const locale of ['pt','en'] as const)test(`${locale}: clickable and unresolved players share dimensions, positions and verified EA values`,()=>{
  const card=renderToStaticMarkup(createElement(Card,{locale,name:'Very long player name without clipping',position:'LD',overall:0,href:`/${locale}/jogadores/known`,image:null}))
  assert.match(card,/href=/);assert.match(card,/positionText/);assert.match(card,/data-position-family=/)
  assert.match(card,/EA<\/small> 0/);assert.match(card,/portraitFallback/)
  const unknown=renderToStaticMarkup(createElement(Card,{locale,name:'Unresolved identity',position:'D',positionLabel:'Defender',overall:null,note:'Not linked'}))
  assert.doesNotMatch(unknown,/<a /);assert.match(unknown,/—/);assert.match(unknown,/Not linked/)
  const pitch=renderToStaticMarkup(createElement(Pitch,{label:'QA',rows:squadSlots('4-3-3-attack'),renderSlot:slot=>createElement('button',{'data-original-id':slot.id},slot.position)}))
  assert.match(pitch,/<section[^>]*aria-label="QA"/,'preserve the named starting-lineup region for assistive technology')
  assert.equal((pitch.match(/data-tactical-slot=/g)??[]).length,11)
  assert.equal((pitch.match(/data-original-id=/g)??[]).length,11)
  assert.match(pitch,/grid-column:1 \/ span 4/);assert.match(pitch,/grid-column:17 \/ span 4/)
  assert.doesNotMatch(pitch,/sourceHash|provider|methodology/)
})
