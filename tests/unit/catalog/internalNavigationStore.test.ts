import test from 'node:test'
import assert from 'node:assert/strict'
import { installInternalNavigation, canReturnInternally, navigationDisclosure, saveNavigationDisclosure } from '../../../app/components/internalNavigationStore'
import { NAVIGATION_KEY, NAVIGATION_MARK, parseNavigationLedger } from '../../../lib/internalNavigation'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import CatalogViews from '../../../app/components/CatalogViews'

function fixture(blocked = false) {
  const saved = new Map<string,PropertyDescriptor | undefined>(), listeners = new Map<string,Set<() => void>>()
  const session = new Map<string,string>(), preferences = new Map([['futscout:catalog-view:v1','{"view":"list","columns":["club"]}']])
  const location = new URL('https://futscout.example/pt/jogadores?search=haaland&page=2')
  const entries: {state:unknown;url:string}[] = [{state:null,url:'https://outside.example/'},{state:{__NA:true,tree:{preserve:true}},url:location.href}]
  let index = 1, globalPreferenceWrites = 0
  const add = (name:string,fn:()=>void) => { if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name)!.add(fn) }
  const remove = (name:string,fn:()=>void) => {listeners.get(name)?.delete(fn)}
  const emit = (name:string) => {for(const fn of listeners.get(name)??[])fn()}
  const history = {
    get state() {return entries[index].state},
    pushState(state:unknown,_unused:string,url?:string|URL|null) {index++;entries.splice(index);entries.push({state,url:new URL(url??location.href,location.href).href});location.href=entries[index].url},
    replaceState(state:unknown,_unused:string,url?:string|URL|null) {entries[index]={state,url:new URL(url??location.href,location.href).href};location.href=entries[index].url},
    back() {if(index>0){index--;location.href=entries[index].url;emit('popstate')}},
    forward() {if(index<entries.length-1){index++;location.href=entries[index].url;emit('popstate')}},
  }
  const originalPush = history.pushState, originalReplace = history.replaceState
  const window = {history,scrollX:0,scrollY:0,addEventListener:add,removeEventListener:remove,scrollTo:({left,top}:{left:number;top:number})=>{window.scrollX=left;window.scrollY=top}}
  const globals: Record<string,unknown> = {window,history,location,document:{referrer:'https://outside.example/',documentElement:{},addEventListener:add,removeEventListener:remove},
    sessionStorage:{getItem:(k:string)=>{if(blocked)throw Error('BLOCKED');return session.get(k)??null},setItem:(k:string,v:string)=>{if(blocked)throw Error('BLOCKED');session.set(k,v)}},
    localStorage:{getItem:(k:string)=>preferences.get(k)??null,setItem:()=>{globalPreferenceWrites++}},
    performance:{getEntriesByType:()=>[]},ResizeObserver:class{observe(){}disconnect(){}},
    requestAnimationFrame:(fn:()=>void)=>setTimeout(fn,0),cancelAnimationFrame:clearTimeout}
  for(const [key,value]of Object.entries(globals)){saved.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,writable:true,configurable:true})}
  return {window,history,session,emit,originalPush,originalReplace,preferenceWrites:()=>globalPreferenceWrites,
    reset(){for(const [key,descriptor]of saved)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key)}}
}

test('actual History API adapter preserves Next state and proves internal push/replace/back/forward',()=>{
  const f=fixture();let stop=()=>{}
  try{
    stop=installInternalNavigation()
    assert.equal(canReturnInternally(),false,'the real browser predecessor is external')
    f.window.scrollY=1190;f.emit('scroll')
    f.history.pushState({__NA:true,tree:{keep:'next'}},'', '/pt/jogadores/erling-haaland?list=targets')
    assert.deepEqual((f.history.state as {tree:unknown}).tree,{keep:'next'})
    assert.equal(canReturnInternally(),true)
    f.history.replaceState({...f.history.state as object,preserved:'yes'},'', '/pt/jogadores/erling-haaland?list=targets&context=GAME')
    assert.equal((f.history.state as {preserved:string}).preserved,'yes')
    const stored=parseNavigationLedger(f.session.get(NAVIGATION_KEY)!, 'https://futscout.example')!
    assert.equal(stored.entries.length,2);assert.equal(stored.entries[0].y,1190)
    assert.equal(JSON.parse(stored.entries[0].views['futscout:catalog-view:v1']).view,'list')
    f.history.back();assert.equal(canReturnInternally(),false)
    f.history.forward();assert.equal(canReturnInternally(),true)
    assert.equal(f.preferenceWrites(),0,'navigation never overwrites global card/list preference or personal data')
    stop();assert.equal(f.history.pushState,f.originalPush);assert.equal(f.history.replaceState,f.originalReplace)
  }finally{stop();f.reset()}
})
test('storage-denied mode keeps safe in-document back without clearing any other storage',()=>{
  const f=fixture(true);let stop=()=>{}
  try{stop=installInternalNavigation();assert.equal(canReturnInternally(),false);f.history.pushState({__NA:true},'', '/pt/clubes/arsenal?tab=squad');assert.equal(canReturnInternally(),true);assert.equal(f.preferenceWrites(),0)}finally{stop();f.reset()}
})

test('calendar disclosure belongs to a history entry, survives reload/back/forward and rejects a late write',()=>{
  const f=fixture();let stop=()=>{}
  try {
    stop=installInternalNavigation()
    f.history.pushState({__NA:true},'', '/en/clubes/afc-bournemouth?tab=fixtures&membershipContext=REAL')
    const calendar=navigationDisclosure('club-calendar-results')!
    assert.equal(calendar.open,false)
    assert(saveNavigationDisclosure(calendar.entry,'club-calendar-results',true))
    f.history.pushState({__NA:true},'', '/en/clubes/afc-bournemouth?tab=trophies&membershipContext=REAL')
    assert.equal(saveNavigationDisclosure(calendar.entry,'club-calendar-results',false),false)
    assert.equal(navigationDisclosure('club-calendar-results')!.open,false)
    f.history.back();assert.equal(navigationDisclosure('club-calendar-results')!.open,true)
    f.history.forward();assert.equal(navigationDisclosure('club-calendar-results')!.open,false)
    f.history.back();stop();stop=installInternalNavigation()
    assert.equal(navigationDisclosure('club-calendar-results')!.open,true)
    const restored=navigationDisclosure('club-calendar-results')!
    assert(saveNavigationDisclosure(restored.entry,'club-calendar-results',false))
    stop();stop=installInternalNavigation();assert.equal(navigationDisclosure('club-calendar-results')!.open,false)
    f.history.pushState({__NA:true},'', '/pt/clubes/arsenal?tab=fixtures&membershipContext=GAME')
    assert.equal(navigationDisclosure('club-calendar-results')!.open,false)
    assert.equal(f.preferenceWrites(),0)
  } finally {stop();f.reset()}
})
test('reload uses its entry marker; a new tab with copied session storage and no marker starts independently',()=>{
  const f=fixture();let stop=()=>{}
  try{
    stop=installInternalNavigation();f.history.pushState({__NA:true},'', '/en/ligas/premier-league?membershipContext=REAL');stop()
    stop=installInternalNavigation();assert.equal(canReturnInternally(),true);stop()
    const state={...f.history.state as Record<string,unknown>};delete state[NAVIGATION_MARK]
    f.originalReplace.call(f.history,state,'', '/en/ligas/premier-league?membershipContext=REAL')
    stop=installInternalNavigation();assert.equal(canReturnInternally(),false)
    assert.equal(f.preferenceWrites(),0)
  }finally{stop();f.reset()}
})
test('a Next/third-party wrapper installed above the adapter cannot cause duplicate entries on remount',()=>{
  const f=fixture();let stop=()=>{}
  try{
    stop=installInternalNavigation()
    const wrappedPush=f.history.pushState,wrappedReplace=f.history.replaceState
    f.history.pushState=function(...args){return wrappedPush.apply(this,args)}
    f.history.replaceState=function(...args){return wrappedReplace.apply(this,args)}
    stop();stop=installInternalNavigation()
    f.history.pushState({__NA:true,tree:{preserve:true}},'', '/pt/clubes/arsenal')
    const state=parseNavigationLedger(f.session.get(NAVIGATION_KEY)!, 'https://futscout.example')!
    assert.equal(state.entries.length,2)
    assert.equal(canReturnInternally(),true)
  }finally{stop();f.reset()}
})
test('native primitive history states remain primitive and cannot claim an unverified back target',()=>{
  const f=fixture();let stop=()=>{}
  try{stop=installInternalNavigation();f.history.pushState('native-state','', '/pt/ligas');assert.equal(f.history.state,'native-state');assert.equal(canReturnInternally(),false)}finally{stop();f.reset()}
})
test('a later streamed catalog boundary matches its server snapshot even with an already active stored list view',()=>{
  const f=fixture();let stop=()=>{}
  try{
    stop=installInternalNavigation();f.history.pushState({__NA:true},'', '/pt/jogadores/erling-haaland');f.history.back()
    const html=renderToStaticMarkup(createElement(CatalogViews,{locale:'pt',cards:'CARD CONTENT',list:'LIST CONTENT'}))
    assert(html.includes('CARD CONTENT'));assert(!html.includes('LIST CONTENT'))
  }finally{stop();f.reset()}
})
