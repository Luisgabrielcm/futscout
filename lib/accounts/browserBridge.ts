import { parseWorkspace,WORKSPACE_KEY,LEGACY_WORKSPACE_KEY } from '../scoutWorkspace'
import { FAVORITES_KEY,parseStoredPlayers } from '../playerSelections'
import { emptyPersonalDocument,personalDocument,type PersonalDocument } from './document'
import { accountReturnTo } from './policy'
import {audienceAction,type AudienceType} from './analytics'

export const ACCOUNT_SCOPE_EVENT='futscout:account-scope'
export const ACCOUNT_CHANGED_EVENT='futscout:account-personal-change'
export const ACCOUNT_REQUIRED_EVENT='futscout:account-required'
export const ACCOUNT_COMPLETED_EVENT='futscout:account-action-completed'
const INTENT_KEY='futscout:account-intent:v1'
const enabled=process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED==='1'
export const accountsBrowserEnabled=()=>enabled
export function accountStorageKeyMatches(key:string|null,base:string){return key===null||key===(enabled?keyFor(base):base)}
let actor:string|null=null,bypass=0,actorReady=false
const memory=new Map<string,string>(),executors=new Map<string,(args:unknown[])=>unknown>()
export type AccountIntent={id:string;operation:string;args:unknown[];at:number;returnTo:string;y:number;expectedActor:string|null}
export function currentAccountActor(){return actor}
function emit(name:string){if(typeof window!=='undefined')window.dispatchEvent(new Event(name))}
function keyFor(key:string,context?:'GAME'|'REAL'){
  const mode=context??(typeof location!=='undefined'&&(new URLSearchParams(location.search).get('membershipContext')==='REAL'||location.pathname.endsWith('/vida-real'))?'REAL':'GAME')
  const scoped=actor&&mode==='REAL'&&['futscout:catalog-view:v1','futscout:club-view:v1'].includes(key)?key+':REAL':key
  return actor?`${scoped}:account:${actor}`:key
}
/** Each user's cache has an independent key, including the storage-blocked fallback. */
export function accountScopedStorage(context?:'GAME'|'REAL'){
  if(typeof window==='undefined')return undefined
  if(!enabled){try{return window.localStorage??(typeof localStorage==='undefined'?undefined:localStorage)}catch{return undefined}}
  return {getItem(key:string){const scoped=keyFor(key,context);if(memory.has(scoped))return memory.get(scoped)!;try{return localStorage.getItem(scoped)}catch{return null}},
    setItem(key:string,value:string){const scoped=keyFor(key,context);try{localStorage.setItem(scoped,value);memory.delete(scoped)}catch{memory.set(scoped,value)}emit(ACCOUNT_CHANGED_EVENT)}}
}
export function selectAccountActor(id:string|null){if(actor===id)return;actor=id;actorReady=false;emit(ACCOUNT_SCOPE_EVENT)}
export function readyAccountActor(id:string){if(actor===id){actorReady=true;emit(ACCOUNT_SCOPE_EVENT)}}
export function registerAccountExecutor(name:string,execute:(args:unknown[])=>unknown){executors.set(name,execute)}
export function protectAccountAction<T,B>(operation:string,args:unknown[],apply:()=>T,blocked:B):T|B{
  if(!enabled||bypass||actor&&actorReady){const result=apply(),events:Record<string,AudienceType>={'workspace.saveList':'list_save','workspace.removeList':'list_remove','workspace.createSquad':'squad_save','workspace.createSquadWithPlayer':'squad_save','workspace.updateSquad':'squad_save','workspace.removeSquad':'squad_remove','comparison.save':'comparison_save'};if(events[operation])audienceAction(events[operation]);return result}
  const intent:AccountIntent={id:crypto.randomUUID(),operation,args,at:Date.now(),returnTo:accountReturnTo(location.pathname+location.search+location.hash,location.origin,location.pathname.startsWith('/en')?'en':'pt'),y:scrollY,expectedActor:actor}
  try{sessionStorage.setItem(INTENT_KEY,JSON.stringify(intent))}catch{/* this tab can still authenticate */}
  pendingMemory=intent;emit(ACCOUNT_REQUIRED_EVENT);return blocked
}
let pendingMemory:AccountIntent|null=null
export function accountIntent():AccountIntent|null{
  try{const raw=pendingMemory??JSON.parse(sessionStorage.getItem(INTENT_KEY)??'null');if(raw&&typeof raw.id==='string'&&Array.isArray(raw.args)&&executors.has(raw.operation)&&Date.now()-raw.at>=0&&Date.now()-raw.at<15*60*1000)return raw}catch{/* invalid/blocked storage */}return null
}
export function clearAccountIntent(){pendingMemory=null;try{sessionStorage.removeItem(INTENT_KEY)}catch{/* no persistent intent */}}
export function replayAccountIntent(intent:AccountIntent,userId:string){
  if(!actor||actor!==userId||intent.expectedActor&&intent.expectedActor!==userId||Date.now()-intent.at>15*60*1000)throw Error('INTENT_ACCOUNT_MISMATCH')
  const run=executors.get(intent.operation);if(!run)throw Error('INTENT_OPERATION_UNAVAILABLE')
  const receiptKey=`futscout:account-intent-completed:${userId}:${intent.id}`
  if(memory.has(receiptKey))return
  bypass++;try{const result=run(intent.args),status=(result as {status?:string}|undefined)?.status;if(result===false||status&&['invalid','missing','full','error'].includes(status))throw Error('INTENT_DESTINATION_UNAVAILABLE');memory.set(receiptKey,'1');clearAccountIntent()}finally{bypass--}
}
const LOCAL_COMPARISONS='futscout:saved-comparisons:v1'
const EXTRA_KEY='futscout:account-personal-metadata:v1'
const read=(storage:Pick<Storage,'getItem'>|undefined,key:string)=>{try{return storage?.getItem(key)??null}catch{return null}}
export function collectPersonalDocument(guest=false,locale:'pt'|'en'='pt'):PersonalDocument{
  let storage:ReturnType<typeof accountScopedStorage>;try{storage=guest?(typeof window==='undefined'?undefined:window.localStorage):accountScopedStorage()}catch{storage=undefined}
  const w=parseWorkspace(read(storage,WORKSPACE_KEY)??read(storage,LEGACY_WORKSPACE_KEY)),document=emptyPersonalDocument()
  let extras:{realFavorites?:string[];preferences?:PersonalDocument['preferences']}={}
  try{extras=JSON.parse(read(storage,EXTRA_KEY)??'{}')}catch{/* unavailable metadata */}
  document.favorites.GAME=parseStoredPlayers(read(storage,FAVORITES_KEY))
  document.favorites.REAL=extras.realFavorites??[]
  document.workspace={lists:w.lists,squads:w.squads,searches:w.searches}
  try{document.comparisons=JSON.parse(read(storage,LOCAL_COMPARISONS)??'[]')}catch{/* unknown legacy data remains untouched */}
  const game=guest?storage:accountScopedStorage('GAME'),real=guest?undefined:accountScopedStorage('REAL')
  const view=read(game,'futscout:catalog-view:v1'),clubView=read(game,'futscout:club-view:v1'),viewReal=read(real,'futscout:catalog-view:v1'),clubViewReal=read(real,'futscout:club-view:v1')
  document.preferences={...extras.preferences,locale:extras.preferences?.locale??locale,context:w.context,...(view?{catalogView:view}:{}),...(clubView?{clubView}:{}),...(viewReal?{catalogViewReal:viewReal}:{}),...(clubViewReal?{clubViewReal}:{})}
  return personalDocument(document)
}
export function installPersonalDocument(document:PersonalDocument){
  if(!actor)throw Error('ACCOUNT_SCOPE_REQUIRED')
  const storage=accountScopedStorage()!,previous=parseWorkspace(storage.getItem(WORKSPACE_KEY)),valid=personalDocument(document)
  bypass++;try{
    storage.setItem(FAVORITES_KEY,JSON.stringify(valid.favorites.GAME))
    storage.setItem(WORKSPACE_KEY,JSON.stringify({...previous,...valid.workspace,context:valid.preferences.context??previous.context}))
    storage.setItem(LOCAL_COMPARISONS,JSON.stringify(valid.comparisons))
    storage.setItem(EXTRA_KEY,JSON.stringify({realFavorites:valid.favorites.REAL,preferences:valid.preferences}))
    for(const [key,value]of [['futscout:catalog-view:v1',valid.preferences.catalogView],['futscout:club-view:v1',valid.preferences.clubView]])if(value)accountScopedStorage('GAME')!.setItem(key!,value)
    for(const [key,value]of [['futscout:catalog-view:v1',valid.preferences.catalogViewReal],['futscout:club-view:v1',valid.preferences.clubViewReal]])if(value)accountScopedStorage('REAL')!.setItem(key!,value)
  }finally{bypass--}emit(ACCOUNT_SCOPE_EVENT)
}
export function accountLocalePreference(locale:'pt'|'en'){
  if(!enabled||!actor)return
  const storage=accountScopedStorage()!;let value:{preferences?:PersonalDocument['preferences']}={};try{value=JSON.parse(storage.getItem(EXTRA_KEY)??'{}')}catch{/* preserve known fields only */}
  storage.setItem(EXTRA_KEY,JSON.stringify({...value,preferences:{...value.preferences,locale}}))
}
export function hasPersonalContent(doc:PersonalDocument){return doc.favorites.GAME.length+doc.favorites.REAL.length+doc.workspace.lists.length+doc.workspace.squads.length+doc.workspace.searches.length+doc.comparisons.length>0}
export function savePersonalComparison(id:string,name:string,context:'GAME'|'REAL',players:string[]){
  return protectAccountAction('comparison.save',[id,name,context,players],()=>{
    const data=collectPersonalDocument(),row={id,name,context,players};data.comparisons=[...data.comparisons.filter(x=>x.id!==id),row];installPersonalDocument(personalDocument(data));return true
  },false)
}
registerAccountExecutor('comparison.save',args=>savePersonalComparison(args[0] as string,args[1] as string,args[2] as 'GAME'|'REAL',args[3] as string[]))
