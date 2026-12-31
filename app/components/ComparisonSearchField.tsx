"use client"

import { useEffect, useRef, useState, type Ref } from 'react'
import type { ComparisonIdentity } from '../../lib/comparisonFlow'
import type { ComparisonContext } from '../../lib/comparisonNavigation'
import type { Locale } from '../../lib/i18n'
import { displayPosition } from '../../lib/i18n/presentation'
import PlayerImage from './PlayerImage'
import UiButton from './UiButton'
import styles from './ComparisonFlow.module.css'

export default function ComparisonSearchField({ index, locale, context, slug, player, selected, ready, pending, initialQuery = '', inputRef, onChoose, onRemove }: {
  index: number; locale: Locale; context: ComparisonContext; slug?: string; player?: ComparisonIdentity; selected: string[]
  ready: boolean; pending: boolean; initialQuery?: string; inputRef: Ref<HTMLInputElement>
  onChoose: (player: ComparisonIdentity, expected?: string) => boolean; onRemove: () => void
}) {
  const pt = locale === 'pt', id = 'comparison-search-' + index
  const label = pt ? (index ? 'Buscar segundo jogador' : 'Buscar primeiro jogador') : (index ? 'Find second player' : 'Find first player')
  const [query, setQuery] = useState(initialQuery), [editing, setEditing] = useState(!!initialQuery)
  const [open, setOpen] = useState(initialQuery.length >= 2), [page, setPage] = useState(1), [retry, setRetry] = useState(0)
  const form = useRef<HTMLFormElement>(null), intent = useRef<string | undefined>(slug)
  const signature = JSON.stringify([context, locale, query.trim(), page, retry])
  const [result, setResult] = useState<{ key: string; players: ComparisonIdentity[]; totalPages: number; error: boolean }>({ key: '', players: [], totalPages: 1, error: false })
  const current = result.key === signature ? result : null
  function close() { setOpen(false); setEditing(false); setQuery(''); setPage(1) }
  useEffect(() => {
    if (!open || query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query.trim(), locale, context, page: String(page) })
        const response = await fetch('/api/comparison/players?' + params, { signal: controller.signal })
        if (!response.ok) throw Error('SEARCH_UNAVAILABLE')
        const data = await response.json() as { players: ComparisonIdentity[]; totalPages: number }
        if (!controller.signal.aborted) setResult({ key: signature, players: data.players.slice(0, 12), totalPages: data.totalPages, error: false })
      } catch {
        if (!controller.signal.aborted) setResult({ key: signature, players: [], totalPages: 1, error: true })
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [open, query, locale, context, page, signature])
  return <form ref={form} className={styles.searchField}
    onSubmit={event => { event.preventDefault(); setRetry(value => value + 1) }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close() }}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); form.current?.querySelector('input')?.focus() }
      if (event.key === 'ArrowDown' && event.target instanceof HTMLInputElement && open) {
        const first = form.current?.querySelector<HTMLButtonElement>('ul button:not(:disabled)')
        if (first) { event.preventDefault(); first.focus() }
      }
    }}>
    <label htmlFor={id} className="srOnly">{label}</label>
    <div className={styles.inputRow}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
      <input ref={inputRef} id={id} type="search" value={editing ? query : player?.name ?? ''} placeholder={label}
        maxLength={120} autoComplete="off" disabled={!ready || pending} aria-controls={open ? id + '-results' : undefined}
        onFocus={event => event.currentTarget.select()}
        onChange={event => {
          if (!editing) intent.current = slug
          setEditing(true); setQuery(event.target.value); setPage(1); setOpen(true)
        }} />
      {(slug || (editing && query)) && <UiButton type="button" variant="ghost" size="compact" disabled={!ready || pending}
        aria-label={slug ? (pt ? 'Remover ' : 'Remove ') + (player?.name ?? slug) : (pt ? 'Limpar busca' : 'Clear search')}
        onClick={() => { if (slug) onRemove(); close(); form.current?.querySelector('input')?.focus() }}>×</UiButton>}
    </div>
    {open && <div className={styles.searchPanel} id={id + '-results'}>
      {query.trim().length < 2 ? <p role="status">{pt ? 'Digite pelo menos dois caracteres.' : 'Type at least two characters.'}</p>
        : !current ? <p role="status">{pt ? 'Buscando jogadores…' : 'Searching players…'}</p>
        : current.error ? <div role="alert"><p>{pt ? 'Não foi possível buscar jogadores.' : 'Could not search players.'}</p>
          <UiButton type="submit" size="compact">{pt ? 'Tentar novamente' : 'Try again'}</UiButton></div>
        : !current.players.length ? <p role="status">{pt ? 'Nenhum jogador encontrado.' : 'No players found.'}</p>
        : <ul className={styles.results} aria-label={pt ? 'Resultados da busca' : 'Search results'}>{current.players.map(candidate => <li key={candidate.slug}>
          <UiButton type="button" variant="selection" className={styles.result} disabled={pending || selected.includes(candidate.slug)}
            data-growth-event={selected.length > 0 ? 'compare_open' : undefined}
            onClick={() => { if (onChoose(candidate, intent.current)) close() }}>
            <PlayerImage locale={locale} src={candidate.image} alt={candidate.name} width={40} height={40}
              className={styles.resultPhoto} fallbackClassName={styles.resultPhoto} />
            <span className={styles.resultCopy}><strong>{candidate.name}</strong>
              <span>{candidate.club ?? (pt ? 'Clube não informado' : 'Club unavailable')} · {displayPosition(candidate.position, locale)}</span>
              {selected.includes(candidate.slug) && <span>{pt ? 'Já selecionado' : 'Already selected'}</span>}
            </span>
          </UiButton>
        </li>)}</ul>}
      {current && !current.error && current.totalPages > 1 && <div className={styles.pagination}>
        <UiButton type="button" size="compact" disabled={page === 1} onClick={() => setPage(value => value - 1)}>{pt ? 'Anterior' : 'Previous'}</UiButton>
        <span>{page}/{current.totalPages}</span>
        <UiButton type="button" size="compact" disabled={page >= current.totalPages} onClick={() => setPage(value => value + 1)}>{pt ? 'Próxima' : 'Next'}</UiButton>
      </div>}
    </div>}
  </form>
}
