import assert from "node:assert/strict"
import test from "node:test"
import {createElement} from "react"
import {renderToStaticMarkup} from "react-dom/server"
import {loadCatalogModule} from "../../helpers/loadCatalogModule"
import {squadCandidatePresentation} from "../../../lib/squadCandidatePresentation"
import {createSquadFromClub,updateSquad,squadSlots,type Squad} from "../../../lib/squadBuilder"
import {createScoutWorkspace,parseWorkspace} from "../../../lib/scoutWorkspace"
import type {SquadMember} from "../../../lib/squadPlanning"
import * as planning from "../../../lib/squadPlanning"

const image=({alt}:{alt:string})=>createElement('span',null,alt)
const card=loadCatalogModule<typeof import('../../../app/components/SquadCandidateCard')>('app/components/SquadCandidateCard.tsx',{'./PlayerImage':image,'./SquadCandidateCard.module.css':{}})
const {default:All}=loadCatalogModule<typeof import('../../../app/components/SquadAllPlayers')>('app/components/SquadAllPlayers.tsx',{
  './PlayerImage':image,'./SquadCandidateCard':card,'./SquadAllPlayers.module.css':{},'../../lib/squadPlanning':planning,
})
const one:SquadMember={id:'one',slug:'one',name:'Alexandre Nome Longo',club:'Club',position:'MC',secondaryPositions:['PD','MC','ATA','GOL'],baseOverall:80,potential:87,age:22,market:null,weeklyWage:null}
const two:SquadMember={...one,id:'two',slug:'two',name:'Two'}
const team:Squad={id:'old',name:'Old personal squad',context:'GAME',formation:'4-3-3',players:['one','two'],lineup:{'1-0':'one'}}
const render=(squad=team,players:SquadMember[]=[one,two],locale:'pt'|'en'='en',loading=false)=>renderToStaticMarkup(createElement(All,{squad,players,locale,loading}))

test('all players derives unique current membership, follows moves/add/remove and retains published potential and positions',()=>{
  const html=render();assert.equal((html.match(/data-player-slug=/g)??[]).length,2)
  for(const label of ['All players','Starter','Reserve','Contract until','Weekly salary','>87<','>CM<','>RW<','>ST<','>GK<'])assert(html.includes(label),label)
  const moved=updateSquad(team,{type:'assign',slug:'one'});assert.doesNotMatch(render(moved),/>Starter</)
  const added=updateSquad(moved,{type:'add',slug:'three'});assert.equal((render(added).match(/data-player-slug=/g)??[]).length,3)
  assert.equal((render(updateSquad(added,{type:'remove',slug:'two'})).match(/data-player-slug=/g)??[]).length,2)
  assert.equal((render({...team,players:['one','one','two']}).match(/data-player-slug=/g)??[]).length,2)
  assert.match(html,/href="\/en\/jogadores\/one"/)
})

test('shared economics retain context, currency, estimates, exact contract precision and all three clause states',()=>{
  for(const locale of ['pt','en'] as const)for(const context of ['REAL','GAME'] as const){
    const p={...one,candidatePresentation:squadCandidatePresentation({marketValue:2_000_000,marketCurrency:'GBP',economicMarketValue:{provider:'FUTSCOUT_VALUE'} as never,careerEconomicCells:{salary:{value:locale==='pt'?'USD 2.500/semana':'USD 2,500/week',source:'Estimated'},contract:{value:'2028',source:'private source should not leak'},clause:{value:locale==='pt'?'€ 20.000.000':'€ 20,000,000',source:'record'}}},locale,context)}
    const html=render({...team,context,players:['one'],plans:{one:{kind:'BUY',fee:{amount:999,currency:'EUR'},wage:{amount:333,currency:'BRL'}}}},[p],locale)
    for(const v of ['GBP 2M','2028','Cenário pessoal','BRL 333'].filter(v=>locale==='pt'||v!=='Cenário pessoal'))assert(html.includes(v),v)
    assert.doesNotMatch(html,/private source|01\/01\/2028|fee|999/)
    assert(html.includes(context==='REAL'?(locale==='en'?'Real Life':'Vida real'):'GAME'))
    assert(html.includes(locale==='en'?'Estimated':'Estimado'))
    assert.match(html,/€ 20M/)
  }
  for(const [value,expected] of [['No clause','No clause'],['€ 0','Clause not informed'],['','Clause not informed']]){
    assert(render(team,[{...one,candidatePresentation:squadCandidatePresentation({careerEconomicCells:{salary:null,contract:null,clause:{value,source:'record'}}},'en','GAME')}]).includes(expected))
  }
  assert.match(render(team,[], 'en',true),/Loading player/);assert.doesNotMatch(render(team,[]),/€ 0|No clause/)
  for(const value of ['2028','Jun 2028','30 Jun 2028']){
    const data=squadCandidatePresentation({careerEconomicCells:{salary:null,contract:{value,source:'Game reference — not a verified real contract'},clause:null}},'en','REAL')
    assert.equal(data.contract?.value,value);assert.equal(data.contract?.gameReference,true)
    assert.match(render(team,[{...one,candidatePresentation:data}]),/Game reference/)
  }
})

test('creating a club squad is off-state, complete, atomic, preserves saved teams, native setup and reload/rename',()=>{
  const candidates=Array.from({length:13},(_,i)=>({slug:'p-'+i,position:squadSlots('4-3-3').flat()[i%11].position,baseOverall:80}))
  const command={type:'club' as const,club:{slug:'man-utd',name:'Man Utd'},players:candidates.map(p=>p.slug),candidates,replace:true}
  for(const players of [[],['one','one'],['../bad'],Array.from({length:129},(_,i)=>'p-'+i)])assert.equal(createSquadFromClub('new','GAME',{...command,players}),null)
  const imported=createSquadFromClub('new','GAME',command)!;assert.equal(imported.lineupSource?.kind,'SUGGESTED');assert.equal(imported.players.length,13)
  const lineup=Object.fromEntries(squadSlots('4-3-3').flat().map((slot,i)=>[slot.id,candidates[i].slug]))
  const native=createSquadFromClub('native','GAME',{...command,setup:{formation:'4-3-3',lineup,source:{kind:'NATIVE',version:'1199'}}})!;assert.equal(native.lineupSource?.kind,'NATIVE');assert.deepEqual(native.lineup,lineup)
  let raw:string|null=null;const storage=()=>({getItem:()=>raw,setItem:(_k:string,v:string)=>{raw=v}}),store=createScoutWorkspace(storage)
  store.createSquad(team.id,team.name,'GAME',team);const before=parseWorkspace(store.snapshot()).squads[0]
  store.createSquad(imported.id,imported.name,'GAME',imported);store.createSquad(imported.id,imported.name,'GAME',imported)
  assert.equal(parseWorkspace(store.snapshot()).squads.length,2);assert.deepEqual(parseWorkspace(store.snapshot()).squads[0],before)
  store.updateSquad(imported.id,{type:'rename',name:'My United'});const reloaded=parseWorkspace(createScoutWorkspace(storage).snapshot()).squads
  assert.equal(reloaded[1].name,'My United');assert.deepEqual(reloaded[1].players,imported.players)
  store.updateSquad(imported.id,{type:'assign',slug:imported.players[0]});assert(!Object.values(parseWorkspace(store.snapshot()).squads[1].lineup).includes(imported.players[0]))
})
