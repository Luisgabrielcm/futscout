'use client'
import Link from 'next/link'
import {useEffect,useId,useRef,useState,type InputHTMLAttributes,type KeyboardEvent} from 'react'
import {useRouter} from 'next/navigation'
import type {Locale} from '../../lib/i18n'
import type {GlobalSuggestion} from '../../services/globalSearch.server'
import ClubBadge from './ClubBadge'
import CompetitionIdentity from './CompetitionIdentity'
import {useScoutWorkspace} from './useScoutWorkspace'
import styles from './GlobalSearch.module.css'
const categories={clubs:['Clubes','Clubs'],leagues:['Campeonatos','Competitions'],countries:['Países e nacionalidades','Countries and nationalities'],players:['Jogadores','Players'],search:['Pesquisa de jogadores','Player search']} as const
const allowed=(item:GlobalSuggestion,locale:Locale)=>item&&typeof item.label==='string'&&item.label.length<=220&&typeof item.href==='string'&&item.href.startsWith('/'+locale+'/')&&Object.hasOwn(categories,item.kind)
export default function SmartSearchInput({locale,context:providedContext,purpose='players',catalog='',defaultValue='',...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'value'|'onChange'|'defaultValue'> & {locale:Locale;context:'GAME'|'REAL';purpose?:'global'|'players';catalog?:string;defaultValue?:string}){
 const workspace=useScoutWorkspace(),context=purpose==='global'?workspace.context:providedContext
 const scope=JSON.stringify([locale,context,catalog,purpose])
 const [value,setValue]=useState(defaultValue),[data,setData]=useState<{query:string;scope:string;items:GlobalSuggestion[]}>({query:'',scope:'',items:[]}),[open,setOpen]=useState(false),[active,setActive]=useState(-1),[composing,setComposing]=useState(false)
 const id=useId(),wrapper=useRef<HTMLDivElement>(null),revision=useRef<string|null>(null),router=useRouter()
 const items=data.query===value.trim()&&data.scope===scope?data.items:[],visible=open&&items.length>0
 useEffect(()=>{
  if(!open)return
  // Close after the outside click has reached its target. Closing on pointer
  // blur moves the mobile submit button between pointerdown and pointerup.
  const outside=(event:MouseEvent)=>{if(!wrapper.current?.contains(event.target as Node))setOpen(false)}
  document.addEventListener('click',outside)
  return()=>document.removeEventListener('click',outside)
 },[open])
 useEffect(()=>{
  if(value.trim().length<2||composing)return
  const controller=new AbortController(),query=value.trim().slice(0,200)
  const timer=setTimeout(()=>{
   const params=new URLSearchParams({q:query,locale,context,purpose,catalog})
   if(revision.current)params.set('version',revision.current)
   const load=async()=>{let response=await fetch('/api/search/suggestions?'+params,{signal:controller.signal})
    if(response.status===409){params.delete('version');revision.current=null;response=await fetch('/api/search/suggestions?'+params,{signal:controller.signal})}
    if(!response.ok)throw Error('SEARCH_UNAVAILABLE')
    const result=await response.json()
    if(result.query!==query||!Array.isArray(result.items)||result.items.length>16||!result.items.every((item:GlobalSuggestion)=>allowed(item,locale)))throw Error('INVALID_SEARCH_RESULT')
    if(!controller.signal.aborted){revision.current=typeof result.revision==='string'?result.revision:null;setData({query,scope,items:result.items});setActive(-1)}
   }
   void load().catch(()=>{if(!controller.signal.aborted)setData({query,scope,items:[]})})
  },250)
  return()=>{clearTimeout(timer);controller.abort()}
 },[value,locale,context,catalog,purpose,composing,scope])
 function key(event:KeyboardEvent<HTMLInputElement>){
  if(event.nativeEvent.isComposing)return
  if(event.key==='Escape'||event.key==='Tab'){setOpen(false);setActive(-1)}
  else if(items.length&&(event.key==='ArrowDown'||event.key==='ArrowUp')){event.preventDefault();setOpen(true);setActive(a=>a<0?(event.key==='ArrowDown'?0:items.length-1):(a+(event.key==='ArrowDown'?1:-1)+items.length)%items.length)}
  else if(visible&&active>=0&&event.key==='Enter'){event.preventDefault();setOpen(false);router.push(items[active].href)}
 }
 return <div className={styles.input} ref={wrapper}>
  <input {...props} type="search" name={props.name??'search'} maxLength={200} autoComplete="off" value={value}
   onChange={event=>{setValue(event.currentTarget.value);setActive(-1);setOpen(true)}} onFocus={()=>setOpen(true)} onKeyDown={key}
   onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)}
   role="combobox" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible?id:undefined} aria-activedescendant={visible&&active>=0?id+'-'+active:undefined}/>
  {visible&&<ul id={id} className={styles.suggestions} role="listbox" aria-label={locale==='en'?'Suggestions':'Sugestões'}>
   {items.map((item,index)=><li key={item.kind+':'+item.href} role="presentation">
    {(index===0||items[index-1].kind!==item.kind)&&<div className={styles.group} role="presentation">{categories[item.kind][locale==='en'?1:0]}</div>}
    <Link prefetch={false} tabIndex={-1} role="option" id={id+'-'+index} aria-selected={active===index} href={item.href} className={styles.option}
     onClick={()=>{setOpen(false);setActive(-1)}} onFocus={()=>setActive(index)}>
     {item.kind==='clubs'&&item.image&&<ClubBadge locale={locale} name={item.label} src={item.image} size="small"/>}{item.kind==='leagues'?<CompetitionIdentity locale={locale} name={item.label} logoUrl={item.image}/>:<span>{item.label}</span>}
    </Link>
   </li>)}
  </ul>}
 </div>
}
