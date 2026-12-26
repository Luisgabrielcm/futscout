import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import ts from "typescript"
import * as jsx from "react/jsx-runtime"
import { isPlayerSlug } from "../../../lib/playerSelections"
type Node={type?:unknown;props?:Record<string,unknown>}
function nodes(v:unknown):Node[]{if(Array.isArray(v))return v.flatMap(nodes);if(!v||typeof v!=='object')return [];const n=v as Node;return[n,...nodes(n.props?.children)]}
function text(v:unknown):string{if(Array.isArray(v))return v.map(text).join('');if(v&&typeof v==='object')return text((v as Node).props?.children);return typeof v==='string'||typeof v==='number'?String(v):''}
function harness(mode: "import" | "create" = "import"){
  const state:unknown[]=[],requests:{url:string;signal:AbortSignal;resolve:(v:unknown)=>void}[]=[],commands:unknown[]=[]
  let cursor=0,tree:unknown
  const react={useState:(initial:unknown)=>{const i=cursor++;if(!(i in state))state[i]=initial;return[state[i],(v:unknown)=>{state[i]=v}]},useRef:()=>{const i=cursor++;return state[i]??={current:undefined}},useEffect:()=>{}}
  const compiledModule={exports:{} as {default:(p:unknown)=>unknown}}
  const source=ts.transpileModule(readFileSync('app/components/SquadClubImport.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText
  const deps:Record<string,unknown>={react,'react/jsx-runtime':jsx,'./ClubBadge':'badge','../../lib/playerSelections':{isPlayerSlug},'../../lib/squadBuilder':{SQUAD_PLAYER_LIMIT:128}}
  runInNewContext(source,{module:compiledModule,exports:compiledModule.exports,AbortController,URLSearchParams,
    FormData:class{constructor(private data:{q:string}){}get(){return this.data.q}},document:{querySelector:()=>null},
    require:(name:string)=>{assert(Object.hasOwn(deps,name),name);return deps[name]},
    fetch:(url:string,{signal}:{signal:AbortSignal})=>new Promise(resolve=>requests.push({url,signal,resolve}))})
  const render=()=>{cursor=0;tree=compiledModule.exports.default({locale:'en',context:'GAME',mode,execute:(c:unknown)=>{commands.push(c);return true}})}
  const click=(label:string)=>{const b=nodes(tree).find(n=>n.type==='button'&&text(n)===label);assert(b,label);return(b.props!.onClick as ()=>unknown)()}
  return{render,requests,commands,click,content:()=>text(tree),
    search(q:string){const form=nodes(tree).find(n=>n.type==='form')!;(form.props!.onSubmit as (e:unknown)=>void)({preventDefault(){},currentTarget:{q}})},
    async reply(i:number,data:unknown,ok=true){requests[i].resolve({ok,json:async()=>data});await new Promise(r=>setImmediate(r))}}
}
const club={slug:'man-utd',name:'Man Utd',count:30}
test('late aborted searches cannot overwrite latest clubs or pagination; clearing resets page',async()=>{
  const h=harness();h.render();h.search('Manchester');h.render();h.search('United');h.render()
  assert.equal(h.requests[0].signal.aborted,true)
  await h.reply(1,{clubs:[club],page:1,totalPages:2,total:25});h.render()
  await h.reply(0,{clubs:[{...club,name:'Old response'}],page:9,totalPages:9,total:999});h.render()
  assert.match(h.content(),/Man Utd/);assert.doesNotMatch(h.content(),/Old response|999/)
  h.click('Next');assert.match(h.requests[2].url,/page=2/);assert.match(h.requests[2].url,/q=United/)
  h.render();h.search('');assert.match(h.requests[3].url,/page=1/)
  await h.reply(3,{clubs:[],page:1,totalPages:1,total:0});h.render();assert.match(h.content(),/No clubs found/)
})

test('creation fetches and confirms the complete club before a single atomic command; repeated clicks do not duplicate',async()=>{
  const h=harness('create');h.render();h.search('Manchester United');await h.reply(0,{clubs:[club],page:1,totalPages:1,total:1});h.render()
  h.click('Select');h.click('Select');assert.equal(h.requests.length,2)
  await h.reply(1,{club,players:['one','two'],total:2});h.render()
  assert.equal(h.commands.length,0);assert.match(h.content(),/Automatic organization by FutScout/)
  h.click('Create squad · Man Utd');h.click('Create squad · Man Utd');assert.equal(h.commands.length,1)
})

test('creation failures, identity drift and cancellation before confirmation never execute',async()=>{
  const h=harness('create');h.render();h.search('United');await h.reply(0,{clubs:[club],page:1,totalPages:1,total:1});h.render()
  h.click('Select');await h.reply(1,{},false);h.render();assert.match(h.content(),/Could not import/);assert.equal(h.commands.length,0)
  h.click('Select');await h.reply(2,{club:{...club,slug:'other-club'},players:['one'],total:1});h.render();assert.equal(h.commands.length,0)
  h.click('Select');await h.reply(3,{club,players:['one'],total:1});h.render();assert.equal(h.commands.length,0)
  h.search('City');h.render();assert.doesNotMatch(h.content(),/Create squad · Man Utd/);assert.equal(h.commands.length,0)
})
test('import preserves completeness guards and applies only an unambiguous complete roster',async()=>{
  const h=harness();h.render();h.search('Man Utd');await h.reply(0,{clubs:[club],page:1,totalPages:1,total:1});h.render()
  h.click('Import');await h.reply(1,{club,players:['a'],total:30});h.render();assert.equal(h.commands.length,0)
  h.click('Import');await h.reply(2,{club,players:['a','a'],total:2});h.render();assert.equal(h.commands.length,0)
  h.click('Import');const players=Array.from({length:30},(_,i)=>'player-'+i);await h.reply(3,{club,players,total:30});h.render()
  assert.equal(h.commands.length,1);assert.equal((h.commands[0] as {players:string[]}).players.length,30)
})
