'use client'
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {useRouter} from 'next/navigation'
import type {Locale} from '../../lib/i18n'
import {useScoutWorkspace} from './useScoutWorkspace'
export default function GlobalSearchForm({locale,context:providedContext,children}:{locale:Locale;context?:'GAME'|'REAL';children:ReactNode}){
 const workspace=useScoutWorkspace(),context=providedContext??workspace.context
 const router=useRouter(),request=useRef<AbortController|null>(null),[pending,setPending]=useState(false),[failed,setFailed]=useState(false)
 useEffect(()=>()=>request.current?.abort(),[])
 async function submit(event:FormEvent<HTMLFormElement>){
  const fields=new FormData(event.currentTarget),query=String(fields.get('search')??'').trim()
  if(!query)return
  event.preventDefault();request.current?.abort();const controller=new AbortController();request.current=controller;setPending(true);setFailed(false)
  try{const response=await fetch('/api/search/resolve?'+new URLSearchParams({q:query,locale,context}),{signal:controller.signal,cache:'no-store'})
   if(!response.ok)throw Error('SEARCH_UNAVAILABLE')
   const result=await response.json();if(typeof result.href!=='string'||!result.href.startsWith('/'+locale+'/'))throw Error('INVALID_SEARCH_TARGET')
   if(!controller.signal.aborted)router.push(result.href)
  }catch{if(!controller.signal.aborted)setFailed(true)}finally{if(!controller.signal.aborted)setPending(false)}
 }
 return <><form action="/api/search/navigate" method="get" className="searchBox" role="search" aria-label={locale==='en'?'Search player, club or nationality':'Pesquisar jogador, clube ou nacionalidade'} onSubmit={submit} aria-busy={pending}>
  <input type="hidden" name="locale" value={locale}/><input type="hidden" name="context" value={context}/>{children}
 </form>{failed&&<p role="alert">{locale==='en'?'Could not search. Try again.':'Não foi possível buscar. Tente novamente.'}</p>}</>
}
