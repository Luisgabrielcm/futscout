import assert from "node:assert/strict"
import test from "node:test"
import {cloneElement,createElement} from "react"
import {renderToStaticMarkup} from "react-dom/server"
import {loadCatalogModule} from "../../helpers/loadCatalogModule"
import type {Squad} from "../../../lib/squadBuilder"
import * as planning from "../../../lib/squadPlanning"

const saved:Squad={id:"saved-team",name:"My saved club",context:"GAME",formation:"4-3-3",players:[],lineup:{}}
function fixture(query:string,squads:Squad[]=[saved]){
  const memberReads:string[][]=[]
  const params=new URLSearchParams(query),routes:string[]=[]
  const blank=()=>null
  const {default:View}=loadCatalogModule<typeof import('../../../app/components/SquadsView')>('app/components/SquadsView.tsx',{
    'next/navigation':{useSearchParams:()=>params,useRouter:()=>({push:(href:string)=>routes.push(href),replace:(href:string)=>routes.push(href)})},
    './useScoutWorkspace':{useScoutWorkspace:()=>({squads,context:'GAME'}),scoutWorkspace:{isPersistent:()=>true}},
    './usePlayerSelections':{usePlayerSelections:()=>({ready:true,slugs:[]})},
    './useSquadMembers':{useSquadMembers:(slugs:string[])=>{memberReads.push(Array.from(slugs));return{players:[],loading:false,error:false,retry:blank}}},
    './SquadClubImport':()=>createElement('div',{'data-testid':'club-search'},'Shared club search'),
    './SquadPositionPicker':blank,'./SquadFinance':{__esModule:true,default:()=>createElement('div',null,'Financial editor'),SquadPlayerPlan:blank},
    './SquadRosterCard':{__esModule:true,default:blank,SquadRoleBadge:blank,nativeSquadRole:blank},
    './SquadAllPlayers':()=>createElement('div',null,'Complete squad list'),
    './PlayerImage':blank,'./PlayerActions':blank,
    '../../lib/squadPlanning':planning,
  })
  const tree=createElement(View,{locale:'en',context:'GAME',requested:[],players:[]})
  return{tree,html:()=>renderToStaticMarkup(tree),reads:memberReads,routes}
}
for(const locale of ['en','pt'] as const)test(`${locale}: entry is an introduction, not an automatically opened saved editor`,()=>{
  const f=fixture('context=GAME'),html=renderToStaticMarkup(cloneElement(f.tree,{locale}))
  assert.match(html,locale==='en'?/Build your squad/:/Monte seu elenco/)
  assert.match(html,locale==='en'?/Create squad with a club/:/Criar elenco com um clube/)
  assert.match(html,locale==='en'?/My squads/:/Meus elencos/)
  assert.match(html,/squad=saved-team/)
  assert.doesNotMatch(html,/squadPitch|Financial editor|Complete squad list|squadMetrics|squadTacticsToolbar/)
  assert.deepEqual(f.reads,[[]]);assert.deepEqual(f.routes,[])
})
test('entry without saved squads keeps only the primary creation path',()=>{
  const html=fixture('context=GAME',[]).html()
  assert.match(html,/Build your squad/);assert.doesNotMatch(html,/My squads|Create empty squad|squadPitch/)
})
test('saved club squad reserves crest space; custom squad does not invent a club crest',()=>{
  const withClub=fixture('context=GAME',[{...saved,sourceClub:{slug:'atlanta-united',name:'Atlanta United'}}]).html()
  assert.match(withClub,/Atlanta United/)
  assert.match(withClub,/clubBadge/)
  const custom=fixture('context=GAME').html()
  assert.doesNotMatch(custom,/clubBadge/)
})
test('explicit saved links open the existing editor and offer a canonical return to the introduction',()=>{
  const html=fixture('context=GAME&squad=saved-team').html()
  assert.match(html,/My squads/);assert.doesNotMatch(html,/Back to my squads/);assert.match(html,/href="\/en\/elencos\?context=GAME"/)
  assert.match(html,/squadPitch|Financial editor/);assert.match(html,/Complete squad list/)
  assert.doesNotMatch(html,/Build your squad/)
})
test('unknown direct links never substitute a different saved squad',()=>{
  const html=fixture('context=GAME&squad=unknown').html()
  assert.match(html,/not available in this browser/);assert.doesNotMatch(html,/squadPitch|Financial editor/)
  assert.match(html,/My saved club/)
})
test('creation is a URL-addressable step and does not reveal an existing editor from the entry',()=>{
  const html=fixture('context=GAME&create=club').html()
  assert.match(html,/Shared club search/);assert.doesNotMatch(html,/squadPitch|Financial editor/)
})
test('landing server read ignores stale player-search and member parameters, and editors avoid a duplicate server search',async()=>{
  const calls:string[]=[]
  const {default:Page}=loadCatalogModule<typeof import('../../../app/[locale]/elencos/page')>('app/[locale]/elencos/page.tsx',{
    '../../../services/squadRead.server':{readSquadMembers:async()=>{calls.push('members');return[]}},
    '../../../services/playerService':{getPlayers:async()=>{calls.push('search');return{players:[]}}},
    '../../components/DirectoryCatalog':{DirectoryNav:()=>null},'../../components/SquadsView':()=>null,'../../components/squads.css':{},
  })
  await Page({params:Promise.resolve({locale:'en'}),searchParams:Promise.resolve({q:'Old search',players:'one'})})
  assert.deepEqual(calls,[])
  await Page({params:Promise.resolve({locale:'en'}),searchParams:Promise.resolve({squad:'saved-team',q:'Search',players:'one'})})
  assert.deepEqual(calls,['members'])
})


test('editor puts a labelled player search before the pitch and keeps alternatives collapsed',()=>{
  const html=fixture('context=GAME&squad=saved-team').html()
  assert.match(html,/squadSearchBar/)
  assert.match(html,/Add a player/)
  assert.match(html,/Name, club or nationality/)
  assert.ok(html.indexOf('squadSearchBar')<html.indexOf('squadPitch'))
  assert.match(html,/<details class="scoutDisclosure squadSearchAlternatives"/)
  assert.match(html,/Other ways to add/)
  assert.doesNotMatch(html,/Shared club search|squadSearchResults/)
  const creating=fixture('context=GAME&squad=saved-team&create=club').html()
  assert.match(creating,/Shared club search/)
})

for(const locale of ['en','pt'] as const)test(`${locale}: editor shows one clear squad menu without losing actions`,()=>{
  const html=renderToStaticMarkup(cloneElement(fixture('context=GAME&squad=saved-team').tree,{locale}))
  assert.match(html,locale==='en'?/Current squad/:/Elenco atual/)
  assert.match(html,locale==='en'?/Create squad/:/Criar elenco/)
  assert.match(html,locale==='en'?/Manage/:/Gerenciar/)
  assert.match(html,/href="#squad-editor"/)
  for(const action of (locale==='en'?['Rename','Duplicate squad','Create empty squad','Delete squad']:['Renomear','Duplicar elenco','Criar elenco vazio','Excluir elenco'])) assert.ok(html.includes(action),action)
  assert.doesNotMatch(html,/More options|Mais opções|Create squad from a club|Criar elenco de um clube/)
})
