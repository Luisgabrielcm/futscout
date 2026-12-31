import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emptyPersonalDocument} from '../../../lib/accounts/document'

test('account browser scopes preserve guest data, isolate owners and replay an intent only once',async()=>{
 process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED='1'
 const previous=new Map<string,PropertyDescriptor|undefined>(),values=new Map<string,string>(),sessionValues=new Map<string,string>(),storage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,value)},removeItem:(key:string)=>values.delete(key)},target=new EventTarget()
 const globals={window:Object.assign(target,{localStorage:storage}),localStorage:storage,sessionStorage:{getItem:(key:string)=>sessionValues.get(key)??null,setItem:(key:string,value:string)=>{sessionValues.set(key,value)},removeItem:(key:string)=>sessionValues.delete(key)},location:{pathname:'/pt/favoritos',search:'?list=one',hash:'',origin:'https://futscout.test'},scrollY:173}
 for(const [key,value]of Object.entries(globals)){previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})}
 try{
  const bridge=await import('../../../lib/accounts/browserBridge'),key='futscout:favorites:v1';storage.setItem(key,JSON.stringify(['guest-player']))
  bridge.selectAccountActor('a');bridge.readyAccountActor('a');bridge.accountScopedStorage()!.setItem(key,JSON.stringify(['player-a']))
  bridge.selectAccountActor('b');bridge.readyAccountActor('b');assert.equal(bridge.accountScopedStorage()!.getItem(key),null)
  const doc=emptyPersonalDocument();doc.favorites.REAL=['real-b'];bridge.installPersonalDocument(doc);assert.deepEqual(bridge.collectPersonalDocument().favorites.REAL,['real-b'])
  bridge.selectAccountActor('a');assert.equal(bridge.accountScopedStorage()!.getItem(key),JSON.stringify(['player-a']));assert.equal(storage.getItem(key),JSON.stringify(['guest-player']))
  bridge.selectAccountActor(null);let executions=0;bridge.registerAccountExecutor('isolated.save',()=>{executions++;return true})
  assert.equal(bridge.protectAccountAction('isolated.save',[],()=>true,false),false);const intent=bridge.accountIntent()!;assert.equal(intent.y,173)
  bridge.selectAccountActor('a');bridge.readyAccountActor('a');bridge.replayAccountIntent(intent,'a');bridge.replayAccountIntent(intent,'a');assert.equal(executions,1)
  bridge.selectAccountActor('b');assert.throws(()=>bridge.replayAccountIntent(intent,'a'),/INTENT_ACCOUNT_MISMATCH/)
  assert.equal(storage.getItem(key),JSON.stringify(['guest-player']))
 }finally{for(const [key,value]of previous)if(value)Object.defineProperty(globalThis,key,value);else Reflect.deleteProperty(globalThis,key);delete process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED}
})
