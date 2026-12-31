import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

function fixture(){
 let now=10000,refreshes=0,requests=0,reply:unknown={revision:'a'.repeat(64)},timer:(()=>void)|undefined
 const refs:{current:unknown}[]=[],effects:(()=>void|(()=>void))[]=[],listeners=new Map<string,()=>void>()
 const events:{type:string;detail:unknown}[]=[]
 const component=loadCatalogModule<typeof import('../../../app/components/CatalogRevisionObserver')>('app/components/CatalogRevisionObserver.tsx',{
  react:{useRef:(value:unknown)=>{const ref={current:value};refs.push(ref);return ref},useEffect:(fn:()=>void|(()=>void))=>effects.push(fn)},
  'next/navigation':{usePathname:()=>'/pt/favoritos',useRouter:()=>({refresh:()=>{refreshes++}})},
 },{
  AbortController,CustomEvent,Date:{now:()=>now},
  document:{visibilityState:'visible',addEventListener:(key:string,fn:()=>void)=>listeners.set(key,fn),removeEventListener:(key:string)=>listeners.delete(key)},
  window:{addEventListener:(key:string,fn:()=>void)=>listeners.set(key,fn),removeEventListener:(key:string)=>listeners.delete(key),
    dispatchEvent:(event:CustomEvent)=>{events.push({type:event.type,detail:event.detail});return true}},
  setInterval:(fn:()=>void)=>{timer=fn;return 1},clearInterval:()=>{timer=undefined},
  fetch:async()=>{requests++;const observed=reply;return {ok:true,json:async()=>observed}},
 })
 component.default();effects[0]();const cleanup=effects[1]() as ()=>void
 return{refreshes:()=>refreshes,requests:()=>requests,reply:(v:unknown)=>{reply=v},tick:()=>{now+=60000;timer?.()},cleanup,listeners,refs,events}
}
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve()}

test('static shell learns its first revision without redundant refresh and later refreshes only on a genuine change',async()=>{
 const f=fixture();await settle();assert.equal(f.requests(),1);assert.equal(f.refreshes(),0)
 f.tick();await settle();assert.equal(f.refreshes(),0)
 f.reply({revision:'b'.repeat(64)});f.tick();await settle();assert.equal(f.refreshes(),1)
 assert.deepEqual(f.events,[{type:'futscout:catalog-revision',detail:'b'.repeat(64)}],'client identity summaries invalidate with the shared revision')
 f.reply({revision:'invalid'});f.tick();await settle();assert.equal(f.refreshes(),1)
 f.reply({revision:'a'.repeat(64)});f.tick();await settle();assert.equal(f.refreshes(),2,'A rollback must also invalidate the page')
 assert.equal(f.events.at(-1)?.detail,'a'.repeat(64))
 f.cleanup();assert.equal(f.listeners.size,0)
})

test('disabled API stops background probes and cleanup prevents late refreshes',async()=>{
 const f=fixture();await settle();f.reply({revision:null});f.tick();await settle()
 const requests=f.requests();f.tick();await settle();assert.equal(f.requests(),requests)
 f.cleanup()
 const pending=fixture();pending.cleanup();await settle();assert.equal(pending.refreshes(),0);assert.equal(pending.listeners.size,0)
})
