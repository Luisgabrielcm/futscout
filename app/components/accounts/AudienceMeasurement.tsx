'use client'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {usePathname,useSearchParams} from 'next/navigation'
import {AUDIENCE_ACTION,AUDIENCE_CONSENT_KEY,audienceInput,type AudienceType} from '../../../lib/accounts/analytics'
import {growthPage,GROWTH_EVENT} from '../../../lib/growthAnalytics'
import UiButton from '../UiButton'
const consentListeners=new Set<()=>void>()
const consentRead=()=>{try{const x=localStorage.getItem(AUDIENCE_CONSENT_KEY);return x==='granted'||x==='denied'?x:'unknown'}catch{return 'unknown'}}
const consentSubscribe=(fn:()=>void)=>{consentListeners.add(fn);window.addEventListener('storage',fn);return()=>{consentListeners.delete(fn);window.removeEventListener('storage',fn)}}
const unknown=()=> 'unknown' as const,serverReady=()=>false,clientReady=()=>true
export default function AudienceMeasurement({locale,enabled}:{locale:'pt'|'en';enabled:boolean}){
 const pathname=usePathname(),query=useSearchParams().toString(),choice=useSyncExternalStore(consentSubscribe,consentRead,unknown),[editing,setEditing]=useState(false),ready=useSyncExternalStore(consentSubscribe,clientReady,serverReady),en=locale==='en',last=useRef(''),active=useRef(false)
 useEffect(()=>{if(!enabled||choice!=='granted')return;let live=true;void fetch('/api/measurement',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({choice:'granted'})}).then(r=>{if(live)active.current=r.ok});return()=>{live=false;active.current=false}},[enabled,choice])
 useEffect(()=>{
  if(!enabled||choice!=='granted')return
  const page=growthPage(pathname);if(!page)return
  let disposed=false,visibleSince=performance.now(),lastInput=performance.now()
  const send=(type:AudienceType,activeMs=0)=>{if(disposed||!active.current)return;const params=new URLSearchParams(query),context=pathname.endsWith('/vida-real')||params.get('membershipContext')==='REAL'||params.get('context')==='REAL'?'REAL':'GAME',event=audienceInput({id:crypto.randomUUID(),type,path:page.path,context,activeMs});let source='direct';try{const ref=new URL(document.referrer);if(ref.origin!==location.origin)source=/^(www\.)?(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/.test(ref.hostname)?'search':/^(www\.)?(facebook\.com|instagram\.com|t\.co|x\.com)$/.test(ref.hostname)?'social':'referral'}catch{/* direct or hidden referrer */}if(event)void fetch('/api/measurement',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({...event,source}),keepalive:true}).catch(()=>{})}
  const start=setTimeout(()=>{if(last.current!==pathname+query){last.current=pathname+query;send('page_view');if(new URLSearchParams(query).has('q'))send('search')}},1000)
  const input=()=>{lastInput=performance.now()},action=(e:Event)=>{const type=(e as CustomEvent).detail;send(type)},heartbeat=()=>{const now=performance.now();if(document.visibilityState==='visible'&&now-lastInput<60000)send('engagement',Math.min(30000,Math.max(0,Math.round(now-visibleSince))));visibleSince=now}
  const timer=setInterval(heartbeat,30000);window.addEventListener(AUDIENCE_ACTION,action);window.addEventListener(GROWTH_EVENT,action);window.addEventListener('pointerdown',input);window.addEventListener('keydown',input);window.addEventListener('scroll',input,{passive:true});return()=>{heartbeat();disposed=true;clearTimeout(start);clearInterval(timer);window.removeEventListener(AUDIENCE_ACTION,action);window.removeEventListener(GROWTH_EVENT,action);window.removeEventListener('pointerdown',input);window.removeEventListener('keydown',input);window.removeEventListener('scroll',input)}
 },[enabled,choice,pathname,query])
 if(!enabled||!ready||!growthPage(pathname))return null
 const choose=async(next:'granted'|'denied')=>{try{const r=await fetch('/api/measurement',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({choice:next})});if(!r.ok)return;localStorage.setItem(AUDIENCE_CONSENT_KEY,next);for(const listener of consentListeners)listener();setEditing(false);last.current=''}catch{/* preserve prior choice */}}
 return <div className="measurementPreferences"><UiButton type="button" onClick={()=>setEditing(!editing)} aria-expanded={choice==='unknown'||editing}>{en?'Measurement preferences':'Preferências de medição'}</UiButton>{(choice==='unknown'||editing)&&<aside className="measurementChoice" aria-label={en?'Optional measurement':'Medição opcional'}><p>{en?'Allow optional first-party measurement to improve FutScout? It uses pseudonymous cookies and aggregate usage. It does not collect passwords, email addresses, search terms or private lists. You can decline without affecting your account.':'Permitir medição opcional própria para melhorar o FutScout? Usa cookies pseudônimos e uso agregado. Não coleta senhas, e-mails, termos de busca ou listas privadas. Recusar não afeta sua conta.'}</p><a href={`/${locale}/privacidade`}>{en?'Privacy':'Privacidade'}</a><div><UiButton onClick={()=>void choose('denied')}>{en?'Decline':'Recusar'}</UiButton><UiButton onClick={()=>void choose('granted')}>{en?'Allow':'Permitir'}</UiButton></div></aside>}</div>
}
