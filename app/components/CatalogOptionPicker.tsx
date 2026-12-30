"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { SearchOption, SearchOptionPage } from '../../services/playerSearchOptions.server'
import styles from './CatalogOptionPicker.module.css'
import { useHydrationReady } from './useHydrationReady'
import {CompetitionName} from './CompetitionIdentity'

type Page = SearchOptionPage & { revision: string | null }
const completed = new Map<string, Page>()
export default function CatalogOptionPicker({ name, label, placeholder, locale, context, kind, value, selected, league = '', revision, onChange }: {
  name: string; label: string; placeholder: string; locale: 'pt' | 'en'; context: 'GAME' | 'REAL'; kind: 'clubs' | 'leagues'
  value: string; selected?: SearchOption | null; league?: string; revision?: string | null; onChange: (value: string, option?: SearchOption) => void
}) {
  const id = useId(), root = useRef<HTMLDivElement>(null), abort = useRef<AbortController | null>(null)
  const ready = useHydrationReady()
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<string | null>(null), [query, setQuery] = useState('')
  const [above, setAbove] = useState(false)
  const [listHeight, setListHeight] = useState<number | null>(null)
  const text = draft ?? (selected?.value === value ? selected.label : '')
  const [items, setItems] = useState<SearchOption[]>([]), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1), [pages, setPages] = useState(1), [active, setActive] = useState(-1)
  const currentRevision = useRef(revision ?? null), generation = useRef(0)
  useEffect(() => { currentRevision.current = revision ?? null }, [revision])
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => { if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({block:'nearest'}) },[active,id])
  async function load(next = 1, retry = false) {
    abort.current?.abort(); const controller = new AbortController(); abort.current = controller
    const ticket = ++generation.current; setBusy(true); setFailed(false)
    if (next === 1) setItems([])
    const params = new URLSearchParams({ context, kind, q: query, league, page: String(next) })
    if (currentRevision.current) params.set('version', currentRevision.current)
    const key = params.toString()
    try {
      let data = currentRevision.current ? completed.get(key) : undefined
      if (!data) {
        const response = await fetch('/api/catalog/options?' + key, { signal: controller.signal })
        if (response.status === 409 && !retry) {
          const update = await response.json(); currentRevision.current = typeof update.revision === 'string' ? update.revision : null
          if (!controller.signal.aborted) await load(next, true)
          return
        }
        if (!response.ok) throw Error('FILTER_OPTIONS_UNAVAILABLE')
        data = await response.json() as Page
        if (!Array.isArray(data.items) || data.items.length > 40 || data.items.some(row => typeof row.value !== 'string' || typeof row.label !== 'string')) throw Error('FILTER_OPTIONS_INVALID')
        if (data.revision && currentRevision.current === data.revision) {
          if (completed.size >= 64) completed.delete(completed.keys().next().value!)
          completed.set(key, data)
        }
      }
      if (controller.signal.aborted || generation.current !== ticket) return
      setItems(previous => next === 1 ? data!.items : [...previous, ...data!.items]); setPage(data.page); setPages(data.totalPages); setActive(-1)
    } catch { if (!controller.signal.aborted && generation.current === ticket) setFailed(true) }
    finally { if (generation.current === ticket) setBusy(false) }
  }
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => { void load() }, query ? 180 : 0)
    return () => { clearTimeout(timer); abort.current?.abort() }
    // load deliberately follows only the query/context scope, not fetched pages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query, context, kind, league, revision])
  function choose(option?: SearchOption) {
    onChange(option?.value ?? '', option); setDraft(null); setQuery(''); setOpen(false)
  }
  function show() {
    const bounds = root.current?.getBoundingClientRect()
    const spaceBelow = bounds ? window.innerHeight - bounds.bottom - 12 : 0
    const spaceAbove = bounds ? bounds.top - 12 : 0
    const openAbove = !!bounds && spaceBelow < 280 && spaceAbove > spaceBelow
    setAbove(openAbove)
    setListHeight(bounds ? Math.max(0, Math.floor(openAbove ? spaceAbove : spaceBelow)) : null)
    setOpen(true)
  }
  function keyboard(event: KeyboardEvent<HTMLInputElement | HTMLButtonElement>) {
    if (event.key === 'Escape') { setOpen(false); return }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); show(); setActive(index => Math.max(-1, Math.min(items.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))))
    }
    if (event.key === 'Enter' && open) { event.preventDefault(); if (active >= 0) choose(items[active]); else if (!text) choose() }
  }
  return <div ref={root} className={styles.picker} data-above={above || undefined} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) { setOpen(false); setDraft(null) } }}>
    <input type="hidden" name={name} value={value} />
    {kind === 'leagues' ? <button type="button" disabled={!ready} className={styles.trigger} role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
      aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined} onClick={() => open ? setOpen(false) : show()} onKeyDown={keyboard}>
      <CompetitionName>{text || placeholder}</CompetitionName><span aria-hidden="true">⌄</span></button> : <input role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open} aria-controls={id}
      aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined} disabled={!ready} autoComplete="off" value={text} placeholder={placeholder}
      onFocus={() => { setQuery(''); show() }} onKeyDown={keyboard}
      onChange={event => { setDraft(event.target.value); setQuery(event.target.value.slice(0, 120)); onChange(''); show() }} />}
    {open && <ul id={id} role="listbox" aria-label={label} aria-busy={busy} className={styles.list} style={listHeight === null ? undefined : { maxHeight: listHeight }}
      onScroll={event => { const list = event.currentTarget; if (!busy && page < pages && list.scrollHeight - list.scrollTop - list.clientHeight < 70) void load(page + 1) }}>
      <li role="option" aria-selected={!value} className={styles.option} onMouseDown={e => e.preventDefault()} onClick={e => { e.preventDefault(); choose() }}>{placeholder}</li>
      {items.map((option, index) => <li key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value === value} data-active={active === index || undefined}
        className={styles.option} onMouseDown={e => e.preventDefault()} onClick={e => { e.preventDefault(); choose(option) }}>{kind==='leagues'?<CompetitionName>{option.label}</CompetitionName>:option.label}</li>)}
      {busy && <li role="status" className={styles.status}>{locale === 'pt' ? 'Carregando…' : 'Loading…'}</li>}
      {failed && <li className={styles.status}><button type="button" onClick={() => void load()}>{locale === 'pt' ? 'Tentar novamente' : 'Try again'}</button></li>}
    </ul>}
  </div>
}
