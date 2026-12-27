import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { fcIqView } from "../../../lib/fcIq"
import { publicSquadFcIq } from "../../../lib/squadFcIq"
import type { SquadMember } from "../../../lib/squadPlanning"

const {default:Roles}=loadCatalogModule<typeof import('../../../app/components/FcIqRoleLinks')>('app/components/FcIqRoleLinks.tsx',{})
const {default:Card,availableSquadRoles}=loadCatalogModule<typeof import('../../../app/components/SquadRosterCard')>('app/components/SquadRosterCard.tsx',{
  './SquadRosterCard.module.css':{},'./FcIqRoleLinks':Roles,'./PlayerImage':({alt}:{alt:string})=>createElement('span',null,alt),
})
const player:SquadMember={id:'one',slug:'one',name:'Alexandre Nome Muito Longo',age:22,club:'Club',position:'MC',secondaryPosition:'PD',secondaryPositions:['PD','ATA'],baseOverall:75,potential:84,market:null,weeklyWage:null}
const render=(p:SquadMember|undefined=player,locale:'pt'|'en'='pt',code?:number,loading=false)=>renderToStaticMarkup(createElement(Card,{player:p,slug:'one',locale,context:'REAL',code,selected:false,loading,inspect(){},edit(){}}))

test('unselected reserves expose current potential and every confirmed position outside any expansion',()=>{
  const html=render({...player,fcIq:publicSquadFcIq(fcIqView([1,2,18,21,118]))})
  for(const value of ['OVR','>75<','Potencial','>84<','Posição principal','>MC<','>PD<','>ATA<']) assert(html.includes(value),value)
  assert(html.indexOf('>84<')<html.indexOf('<details'))
  const positions=html.slice(html.indexOf('aria-label="Posições confirmadas"'),html.indexOf('</div>',html.indexOf('aria-label="Posições confirmadas"')))
  assert.doesNotMatch(positions,/>GOL</)
  assert.equal((positions.match(/>PD</g)??[]).length,1)
  assert.match(html,/\/pt\/jogadores\/one\/vida-real/)
  assert.match(html,/data-plain="true" aria-label="Potencial: 84"/)
  assert.match(html,/data-position-family="midfield"/)
  assert.match(html,/data-position-family="attack"/)
})
test('all available native roles retain their own position and proven familiarity, with many roles expandable',()=>{
  const p={...player,fcIq:publicSquadFcIq(fcIqView([1,2,18,21,118]))}
  assert.equal(availableSquadRoles(p).length,4)
  const html=render(p,'en')
  assert.match(html,/View roles \(4\)/);assert.match(html,/FC IQ roles · EA FC/)
  assert.doesNotMatch(html,/>FC IQ roles · EA FC</)
  assert.match(html,/fcIqLevel=plus/);assert.match(html,/fcIqLevel=plusplus/)
  assert.match(html,/>GK</);assert.match(html,/>CM</)
  assert.doesNotMatch(html,/<details[^>]*open/)
})
test('a planned role never manufactures native familiarity',()=>{
  const html=render(player,'en',121)
  assert.match(html,/Planned role/);assert.match(html,/Playmaker/)
  assert.doesNotMatch(html,/FC IQ roles not informed/)
  assert.doesNotMatch(html,/fcIqLevel=|>\+\+</)
})
test('withheld roles stay withheld, unknown potential never falls back to an imported number',()=>{
  const p={...player,potential:null,legacyPotential:99,fcIq:{...fcIqView([121]),status:'WITHHELD_CONFLICT' as const}}
  const html=render(p,'en')
  assert.doesNotMatch(html,/identity conflict|fcIqLevel=|>99</)
  assert.equal(availableSquadRoles(p).length,0)
})
test('loading is distinct from unavailable and selection callback remains independent of profile links',()=>{
  const loading=render(undefined,'en',undefined,true)
  // Explicitly omit player; the helper's default is used only by other tests.
  const empty=renderToStaticMarkup(createElement(Card,{slug:'missing',locale:'en',selected:false,loading:true,inspect(){},edit(){}}))
  assert.match(empty,/Loading player/);assert.doesNotMatch(empty,/Unavailable/)
  assert.match(loading,/Updating player/)
  const unavailable=renderToStaticMarkup(createElement(Card,{slug:'missing',locale:'en',selected:false,inspect(){},edit(){}}))
  assert.match(unavailable,/Unavailable/)
  let selected=0
  const tree=Card({player,slug:'one',locale:'en',selected:false,inspect(){selected++},edit(){}})
  const button=(tree.props.children as {props:{onClick?:()=>void}}[])[0]
  button.props.onClick?.();assert.equal(selected,1)
})
test('public squad roles omit source evidence and snapshot versions while preserving display fields',()=>{
  const source=fcIqView([1,121])
  const dto=publicSquadFcIq(source)!
  assert.equal(dto.roles.length,2);assert.equal(dto.roles[1].familiarity,'++')
  assert(!JSON.stringify(dto).includes('rosterVersion'))
  assert(!JSON.stringify(dto).includes('evidence'))
  assert(!('unresolved' in dto))
  assert(source.roles[0].rosterVersion)
})
