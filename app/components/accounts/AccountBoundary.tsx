'use client'

import { createContext,useContext,useEffect,useRef,useState,type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ACCOUNT_CHANGED_EVENT,ACCOUNT_REQUIRED_EVENT,ACCOUNT_COMPLETED_EVENT,accountIntent,clearAccountIntent,collectPersonalDocument,currentAccountActor,hasPersonalContent,installPersonalDocument,replayAccountIntent,selectAccountActor,readyAccountActor,type AccountIntent } from '../../../lib/accounts/browserBridge'
import { createPersonalSync,type SyncStatus } from '../../../lib/accounts/clientSync'
import type { PersonalDocument } from '../../../lib/accounts/document'
import AuthDialog from './AuthDialog'
import UiButton from '../UiButton'
import styles from './accounts.module.css'
import { PRIVACY_VERSION } from '../../../lib/accounts/policy'

export type AccountUser={id:string;name:string;email:string;emailVerified:boolean;image?:string;createdAt:string;locale:'pt'|'en';role:string;plan:string;twoFactorEnabled:boolean;termsVersion:string|null}
const AccountContext=createContext<{enabled:boolean;user:AccountUser|null;open:(mode?:'sign-in'|'sign-up')=>void;refresh:()=>Promise<void>;syncNow:()=>Promise<boolean>;logout:()=>Promise<void>}>({enabled:false,user:null,open:()=>{},refresh:async()=>{},syncNow:async()=>false,logout:async()=>{}})
export const useAccount=()=>useContext(AccountContext)
export async function accountFetch<T>(method:'GET'|'POST',path:string,body?:unknown,owner?:string):Promise<T>{
  const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{'Accept-Language':typeof location!=='undefined'&&location.pathname.startsWith('/en')?'en':'pt',...(body?{'Content-Type':'application/json'}:{}),...(owner?{'x-futscout-account':owner}:{})},body:body?JSON.stringify(body):undefined})
  const data=await response.json();if(!response.ok)throw Object.assign(Error('ACCOUNT_REQUEST_FAILED'),{code:data.error??data.code??'REQUEST_FAILED',status:response.status});return data
}

export default function AccountBoundary({locale,enabled,children}:{locale:'pt'|'en';enabled:boolean;children:ReactNode}){
  const [user,setUser]=useState<AccountUser|null>(null),[mode,setMode]=useState<'sign-in'|'sign-up'|null>(null),[status,setStatus]=useState<SyncStatus>('signed-out'),[importData,setImportData]=useState<PersonalDocument|null>(null)
  const sync=useRef<ReturnType<typeof createPersonalSync>|null>(null),installing=useRef(false),pendingIntent=useRef<AccountIntent|null>(null),active=useRef<AccountUser|null>(null),generation=useRef(0),router=useRouter(),en=locale==='en'
  async function completeIntent(){const intent=pendingIntent.current??accountIntent();if(!intent||!active.current)return;pendingIntent.current=null;replayAccountIntent(intent,active.current.id);if(await sync.current?.flush())window.dispatchEvent(new CustomEvent(ACCOUNT_COMPLETED_EVENT,{detail:{operation:intent.operation}}));
    if(intent.operation==='workspace.saveList'&&location.pathname.endsWith('/favoritos')){const url=new URL(location.href);url.searchParams.set('list',intent.args[0] as string);router.replace(url.pathname+url.search,{scroll:false})}
    requestAnimationFrame(()=>window.scrollTo({top:intent.y,behavior:'instant'}))
  }
  async function refresh(){
    if(!enabled)return
    const ticket=++generation.current,response=await accountFetch<{user:AccountUser|null}>('GET','/api/account/session')
    if(ticket!==generation.current)return
    if(response.user?.id===active.current?.id&&sync.current){setUser(response.user);await sync.current.refresh();return}
    const guest=collectPersonalDocument(true,locale);active.current=response.user;setUser(response.user);selectAccountActor(response.user?.id??null);sync.current=null
    if(!response.user){setStatus('signed-out');return}
    if(response.user.termsVersion!==PRIVACY_VERSION){setMode(null);setStatus('loading');return}
    const id=response.user.id,key=`futscout:personal-outbox:${id}`,ackKey=`futscout:personal-sync-head:${id}`
    sync.current=createPersonalSync({actor:id,read:()=>{if(currentAccountActor()!==id)throw Error('ACCOUNT_CHANGED');return collectPersonalDocument(false,locale)},install:doc=>{if(currentAccountActor()!==id)throw Error('ACCOUNT_CHANGED');installing.current=true;try{installPersonalDocument(doc)}finally{installing.current=false}},
      request:(method,path,body)=>{if(currentAccountActor()!==id)throw Error('ACCOUNT_CHANGED');return accountFetch(method,path,body,id)},outbox:{read:()=>{try{return localStorage.getItem(key)}catch{return null}},write:value=>{try{localStorage.setItem(key,value)}catch{throw Error('OUTBOX_STORAGE_UNAVAILABLE')}},clear:()=>{try{localStorage.removeItem(key)}catch{/* preserve server receipt */}}},
      acknowledged:{read:()=>{try{return localStorage.getItem(ackKey)}catch{return null}},write:value=>{try{localStorage.setItem(ackKey,value)}catch{throw Error('ACK_STORAGE_UNAVAILABLE')}}},
      status:value=>{if(currentAccountActor()===id)setStatus(value)},uuid:()=>crypto.randomUUID()})
    await sync.current.start();if(ticket!==generation.current||currentAccountActor()!==id)return;readyAccountActor(id);setMode(null)
    if(hasPersonalContent(guest)){pendingIntent.current=accountIntent();setImportData(guest)}else await completeIntent()
  }
  async function logout(){generation.current++;await accountFetch('POST','/api/auth/sign-out',{});generation.current++;active.current=null;setUser(null);selectAccountActor(null);sync.current=null;setStatus('signed-out');setImportData(null);clearAccountIntent()}
  useEffect(()=>{
    if(!enabled)return
    let timer:ReturnType<typeof setTimeout>|undefined,live=true
    const required=()=>{if(active.current)pendingIntent.current=accountIntent();else setMode('sign-in')},changed=()=>{if(installing.current||!currentAccountActor())return;clearTimeout(timer);timer=setTimeout(()=>{if(live)void sync.current?.flush()},350)}
    const focus=()=>{void refresh().then(()=>sync.current?.flush()).catch(()=>setStatus('uncertain'))}
    window.addEventListener(ACCOUNT_REQUIRED_EVENT,required);window.addEventListener(ACCOUNT_CHANGED_EVENT,changed);window.addEventListener('focus',focus);window.addEventListener('online',focus)
    const poll=setInterval(focus,60000),bootstrap=setTimeout(focus,0)
    return()=>{live=false;clearTimeout(bootstrap);clearTimeout(timer);clearInterval(poll);window.removeEventListener(ACCOUNT_REQUIRED_EVENT,required);window.removeEventListener(ACCOUNT_CHANGED_EVENT,changed);window.removeEventListener('focus',focus);window.removeEventListener('online',focus)}
    // Boundary is mounted once per locale; mutable sync/actor state stays in refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[enabled,locale])
  return <AccountContext.Provider value={{enabled,user,open:(next='sign-in')=>setMode(next),refresh,syncNow:async()=>await sync.current?.flush()??false,logout}}>{children}
    {enabled&&mode&&<AuthDialog locale={locale} mode={mode} onMode={setMode} onClose={()=>{setMode(null);clearAccountIntent()}} onAuthenticated={refresh}/>}
    {enabled&&user&&!importData&&status!=='saved'&&status!=='loading'&&<aside className={styles.notice} role="status">{status==='conflict'?(en?'Another device changed this workspace. Choose how to reconcile.':'Outro dispositivo alterou seus dados. Escolha como reconciliar.'):
      status==='uncertain'?(en?'Confirmation pending. Your local copy is preserved.':'Confirmação pendente. Sua cópia local está preservada.'):(en?'Synchronizing…':'Sincronizando…')}
      {status==='uncertain'&&<UiButton onClick={()=>void sync.current?.flush(true)}>{en?'Reconcile':'Reconciliar'}</UiButton>}
      {status==='conflict'&&<><UiButton onClick={()=>void sync.current?.resolveConflict('account')}>{en?'Discard pending edits and load account':'Descartar edições pendentes e carregar conta'}</UiButton><UiButton onClick={()=>void sync.current?.resolveConflict('merge')}>{en?'Merge as copies':'Mesclar como cópias'}</UiButton></>}
    </aside>}
    {enabled&&user&&user.termsVersion!==PRIVACY_VERSION&&<aside className={styles.notice} role="region" aria-label={en?'Review terms':'Revisar termos'}>
      <p>{en?'Review the terms and privacy notice before saving to your account.':'Revise os termos e o aviso de privacidade antes de salvar na sua conta.'}</p>
      <a href={`/${locale}/termos`} target="_blank" rel="noopener noreferrer">{en?'Terms':'Termos'}</a> · <a href={`/${locale}/privacidade`} target="_blank" rel="noopener noreferrer">{en?'Privacy':'Privacidade'}</a>
      <UiButton onClick={async()=>{await accountFetch('POST','/api/account/terms',{accepted:true,version:PRIVACY_VERSION});await refresh()}}>{en?'I have reviewed and accept the terms':'Revisei e aceito os termos'}</UiButton>
    </aside>}
    {enabled&&user&&importData&&<aside className={styles.notice} role="region" aria-label={en?'Import browser data':'Importar dados do navegador'}>
      <p>{en?'Import existing browser favorites, lists and squads? Your local copy will remain. Conflicting lists are kept as copies; account preferences take priority.':'Importar favoritos, listas e elencos deste navegador? A cópia local será mantida. Listas conflitantes serão preservadas como cópias; preferências da conta têm prioridade.'}</p>
      <p>{en?'Existing favorites belong to the current Game favorites view. Unrecognized legacy keys remain untouched.':'Os favoritos existentes pertencem à visualização Game atual. Chaves antigas não reconhecidas permanecerão intactas.'}</p>
      <UiButton onClick={async()=>{if(await sync.current?.import(importData)){setImportData(null);await completeIntent()}}}>{en?'Import':'Importar'}</UiButton>
      <UiButton onClick={async()=>{setImportData(null);await completeIntent()}}>{en?'Keep account data':'Manter dados da conta'}</UiButton>
    </aside>}
  </AccountContext.Provider>
}
