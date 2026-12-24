"use client"
import { useEffect, useRef, useState, type FormEvent } from "react"
import type { Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import type { SquadMember } from "../../lib/squadPlanning"
import SquadRosterCard from "./SquadRosterCard"

export default function SquadPositionPicker({locale,position,players,currentSlug,loading=false,blocked,full,roster,select,close}:{
  locale:Locale;position:string;players:SquadMember[];currentSlug?:string;loading?:boolean;blocked:string[];full:boolean;roster:string[];select:(slug:string)=>void;close:()=>void
}) {
  const en=locale==='en', dialog=useRef<HTMLDialogElement>(null), abort=useRef<AbortController|undefined>(undefined)
  const [catalog,setCatalog]=useState(false),[results,setResults]=useState<SquadMember[]>([]),[busy,setBusy]=useState(false)
  const [error,setError]=useState(false),[page,setPage]=useState(1),[pages,setPages]=useState(1),[query,setQuery]=useState(''),[free,setFree]=useState(false)
  const [candidate,setCandidate]=useState(currentSlug ?? '')
  const candidatePlayer=[...players,...results].find(player=>player.slug===candidate)
  const canAssign=!!candidatePlayer&&!blocked.includes(candidate)&&(!full||roster.includes(candidate))&&(!loading||catalog)&&!busy
  useEffect(()=>{const node=dialog.current;node?.showModal();return()=>{abort.current?.abort();node?.close()}},[])
  async function load(next=1,q=query,freeOnly=free) {
    abort.current?.abort();const controller=new AbortController();abort.current=controller
    setCatalog(true);setBusy(true);setError(false);setResults([])
    try {
      const response=await fetch('/api/squads/search?'+new URLSearchParams({locale,position,q,page:String(next),free:freeOnly?'1':'0'}),{signal:controller.signal})
      if(!response.ok)throw Error('SEARCH_FAILED')
      const data=await response.json()
      if(!controller.signal.aborted){setResults(data.players);setPage(data.page);setPages(data.totalPages);setQuery(q);setFree(freeOnly)}
    } catch {if(!controller.signal.aborted)setError(true)}
    finally {if(!controller.signal.aborted)setBusy(false)}
  }
  function search(event:FormEvent<HTMLFormElement>){event.preventDefault();const data=new FormData(event.currentTarget);void load(1,String(data.get('q')??'').trim().slice(0,120),data.get('free')==='on')}
  return <dialog ref={dialog} className="squadPositionDialog" aria-labelledby="squad-position-title" onCancel={event=>{event.preventDefault();close()}}>
    <header><h3 id="squad-position-title">{displayPosition(position,locale)}</h3><button type="button" className="uiButton uiButtonSecondary" onClick={close}>{en?'Close':'Fechar'}</button></header>
    <div className="scoutInlineForm"><button type="button" className="uiButton uiButtonSecondary" aria-pressed={!catalog} onClick={()=>{abort.current?.abort();setBusy(false);setCatalog(false)}}>{en?'Squad':'Elenco'}</button><button type="button" className="uiButton uiButtonSecondary" aria-pressed={catalog} onClick={()=>void load()}>{en?'Search catalogue':'Buscar no catálogo'}</button></div>
    {catalog&&<form className="scoutInlineForm" onSubmit={search}><input name="q" type="search" defaultValue={query} maxLength={120} aria-label={en?'Player, club or nationality':'Jogador, clube ou nacionalidade'} placeholder={en?'Player, club or nationality':'Jogador, clube ou nacionalidade'} /><label><input type="checkbox" name="free" defaultChecked={free} /> {en?'Free agents':'Agentes livres'}</label><button className="uiButton uiButtonSecondary" disabled={busy}>{en?'Search':'Buscar'}</button></form>}
    <div className="squadReserveGrid" aria-busy={busy}>{(catalog?results:players).map(player=>{
      const disabled=blocked.includes(player.slug)||full&&!roster.includes(player.slug)
      return <div className="squadPositionChoice" key={player.slug}><SquadRosterCard player={player} slug={player.slug} locale={locale} targetPosition={position} choosing disabled={disabled} selected={player.slug===candidate} inspect={()=>setCandidate(player.slug)} edit={()=>setCandidate(player.slug)} /></div>
    })}</div>
    {busy&&<p role="status">{en?'Loading…':'Carregando…'}</p>}
    {error&&<p role="alert">{en?'Could not search. Try again.':'Não foi possível buscar. Tente novamente.'}</p>}
    {!catalog&&loading&&<p role="status">{en?'Loading squad players…':'Carregando jogadores do elenco…'}</p>}
    {!busy&&!error&&!(!catalog&&loading)&&!(catalog?results:players).length&&<p role="status">{en?'No players found.':'Nenhum jogador encontrado.'}</p>}
    {catalog&&pages>1&&<div className="scoutInlineForm"><button type="button" className="uiButton uiButtonSecondary" disabled={busy||page<=1} onClick={()=>void load(page-1)}>{en?'Previous':'Anterior'}</button><span>{page}/{pages}</span><button type="button" className="uiButton uiButtonSecondary" disabled={busy||page>=pages} onClick={()=>void load(page+1)}>{en?'Next':'Próxima'}</button></div>}
    <footer className="squadCandidateAction"><p role="status">{candidatePlayer ? (en?'Selected: ':'Selecionado: ')+candidatePlayer.name : en?'Choose a candidate, then assign.':'Escolha um candidato e depois confirme a escalação.'}</p><button type="button" className="uiButton uiButtonPrimary" disabled={!canAssign} onClick={()=>select(candidate)}>{en?'Assign selected player':'Escalar selecionado'}</button></footer>
  </dialog>
}
