"use client"

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { compareHref, type ComparisonContext, type AlternativeMode } from '../../lib/comparisonNavigation'
import type { ComparisonIdentity } from '../../lib/comparisonFlow'
import type { Locale } from '../../lib/i18n'
import { playerProfileHref } from '../../lib/connectedNavigation'
import { displayPosition } from '../../lib/i18n/presentation'
import { usePlayerSelections, comparisonActions } from './usePlayerSelections'
import { rememberComparisonPlayers, useComparisonIdentities } from './useComparisonIdentities'
import ComparisonPlayerIdentity from './ComparisonPlayerIdentity'
import PlayerImage from './PlayerImage'
import UiButton, { buttonClass } from './UiButton'
import styles from './ComparisonFlow.module.css'

type NavigationState = { catalog: string; alternatives?: AlternativeMode; statSeason?: string; statA?: string; statB?: string; statMode?: string }
export default function ComparisonPicker({ locale, context, initial, navigation, initialQuery = '' }: {
  locale: Locale; context: ComparisonContext; initial: ComparisonIdentity[]; navigation: NavigationState; initialQuery?: string
}) {
  const pt = locale === 'pt', { ready, slugs } = usePlayerSelections('comparison')
  const active = ready ? slugs : initial.map(player => player.slug)
  const identities = useComparisonIdentities(active, locale, context, initial)
  const [open, setOpen] = useState(initialQuery.length >= 2 && initial.length < 2), [replacing, setReplacing] = useState<string>()
  const [query, setQuery] = useState(initialQuery), [page, setPage] = useState(1), [retry, setRetry] = useState(0)
  const [feedback, setFeedback] = useState(''), input = useRef<HTMLInputElement>(null)
  const pending = ready && active.join(',') !== initial.map(player => player.slug).join(',')
  const container = useRef<HTMLElement>(null), trigger = useRef<HTMLButtonElement | null>(null), focusNext = useRef<string | undefined>(undefined)
  const signature = JSON.stringify([context, locale, query.trim(), page, retry])
  const [result, setResult] = useState<{ key: string; players: ComparisonIdentity[]; totalPages: number; error: boolean }>({ key: '', players: [], totalPages: 1, error: false })
  const activeKey = active.join(',')
  useEffect(() => {
    if (open) input.current?.focus()
    else if (focusNext.current && !pending) {
      container.current?.querySelector<HTMLElement>(focusNext.current)?.focus({ preventScroll: true })
      focusNext.current = undefined
    }
  }, [open, activeKey, pending])
  function closeSearch() { setOpen(false); setQuery(''); trigger.current?.focus({ preventScroll: true }) }
  useEffect(() => {
    if (!open || query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query.trim(), locale, context, page: String(page) })
        const response = await fetch(`/api/comparison/players?${params}`, { signal: controller.signal })
        if (!response.ok) throw Error('SEARCH_UNAVAILABLE')
        const data = await response.json() as { players: ComparisonIdentity[]; totalPages: number }
        if (!controller.signal.aborted) setResult({ key: signature, players: data.players.slice(0, 12), totalPages: data.totalPages, error: false })
      } catch {
        if (!controller.signal.aborted) setResult({ key: signature, players: [], totalPages: 1, error: true })
      }
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [open, query, locale, context, page, signature])
  function choose(player: ComparisonIdentity) {
    const selected = comparisonActions.select(player.slug, replacing)
    if (selected.status !== 'added' && selected.status !== 'replaced') {
      setFeedback(selected.status === 'duplicate' ? (pt ? 'Este jogador já está selecionado.' : 'This player is already selected.') :
        (pt ? 'Escolha explicitamente qual jogador deseja trocar.' : 'Choose explicitly which player to replace.')); return
    }
    rememberComparisonPlayers([player], locale, context)
    focusNext.current = selected.slugs.length === 2 ? '[data-compare-now]' : '[data-comparison-slot="1"]'
    setOpen(false); setQuery(''); setPage(1); setReplacing(undefined)
    setFeedback(!selected.persisted ? (pt ? 'Seleção mantida apenas nesta sessão: armazenamento indisponível.' : 'Selection kept for this session only: storage unavailable.') :
      selected.slugs.length === 2 ? (pt ? 'Dois jogadores selecionados. Compare agora.' : 'Two players selected. Compare now.') :
      (pt ? 'Primeiro jogador selecionado. Escolha o segundo.' : 'First player selected. Choose the second.'))
  }
  const current = result.key === signature ? result : null
  return <section ref={container} className={styles.picker} aria-label={pt ? 'Seleção de jogadores' : 'Player selection'} aria-busy={pending}>
    <div className={styles.slots}>{[0, 1].map(index => {
      const slug = active[index], player = identities.players[index], label = pt ? (index ? 'Segundo jogador' : 'Primeiro jogador') : (index ? 'Second player' : 'First player')
      return <section key={index} className={`${styles.slot} ${slug ? styles.filled : ''}`} aria-label={label}>
        <h2>{label}</h2>
        {player ? <><ComparisonPlayerIdentity player={player} locale={locale} context={context} />
          <Link href={playerProfileHref(locale, slug, navigation.catalog, context === 'REAL' ? 'real' : 'ea')} prefetch={false}>{pt ? 'Ver perfil' : 'View profile'}</Link></>
          : <p>{slug ? (identities.loading ? (pt ? 'Carregando jogador…' : 'Loading player…') : (pt ? 'Jogador indisponível' : 'Player unavailable')) : (pt ? 'Escolha um jogador para comparar.' : 'Choose a player to compare.')}</p>}
        <div className={styles.slotActions}><UiButton variant={slug ? 'secondary' : 'primary'} disabled={!ready || pending} data-comparison-slot={index}
          onClick={event => { trigger.current = event.currentTarget; setReplacing(slug); setOpen(true); setQuery(''); setPage(1); setFeedback(''); if (open) input.current?.focus() }}>
          {slug ? (pt ? 'Trocar jogador' : 'Change player') : (pt ? 'Selecionar jogador' : 'Select player')}</UiButton>
          {slug && <UiButton variant="ghost" disabled={!ready || pending} aria-label={`${pt ? 'Remover' : 'Remove'} ${player?.name ?? slug}`}
            onClick={() => { comparisonActions.remove(slug); setOpen(false) }}>{pt ? 'Remover jogador' : 'Remove player'}</UiButton>}</div>
      </section>
    })}</div>
    <div className={styles.selectionActions}>
      <p role="status">{feedback || (active.length === 2 ? (pt ? 'Pronto para comparar.' : 'Ready to compare.') : (pt ? 'Selecione dois jogadores.' : 'Select two players.'))}</p>
      {!!active.length && <UiButton variant="ghost" disabled={!ready || pending} onClick={() => { comparisonActions.clear(); setOpen(false) }}>{pt ? 'Limpar comparação' : 'Clear comparison'}</UiButton>}
      {active.length === 2 ? <Link href={compareHref(locale, active, { ...navigation, context }) + '#comparison-results'} prefetch={false}
        className={buttonClass('primary')} data-growth-event="compare_open" data-compare-now>{pt ? 'Comparar agora' : 'Compare now'}</Link>
        : <UiButton variant="primary" disabled>{pt ? 'Comparar agora' : 'Compare now'}</UiButton>}
    </div>
    {open && <form className={styles.search} onSubmit={event => { event.preventDefault(); setRetry(value => value + 1) }}
      onKeyDown={event => { if (event.key === 'Escape') closeSearch() }}>
      <div className={styles.searchHeading}><h2>{replacing ? (pt ? 'Trocar jogador selecionado' : 'Replace selected player') : (pt ? 'Buscar jogador' : 'Find a player')}</h2>
        <UiButton variant="ghost" type="button" onClick={closeSearch}>{pt ? 'Fechar busca' : 'Close search'}</UiButton></div>
      <label htmlFor="comparison-search">{pt ? 'Buscar jogador' : 'Find a player'}</label>
      <input ref={input} id="comparison-search" type="search" value={query} maxLength={120} autoComplete="off"
        onChange={event => { setQuery(event.target.value); setPage(1) }} />
      {query.trim().length < 2 ? <p>{pt ? 'Digite pelo menos dois caracteres.' : 'Type at least two characters.'}</p>
        : !current ? <p role="status">{pt ? 'Buscando jogadores…' : 'Searching players…'}</p>
        : current.error ? <div role="alert"><p>{pt ? 'Não foi possível buscar jogadores.' : 'Could not search players.'}</p><UiButton type="submit">{pt ? 'Tentar novamente' : 'Try again'}</UiButton></div>
        : !current.players.length ? <p role="status">{pt ? 'Nenhum jogador encontrado.' : 'No players found.'}</p>
        : <ul className={styles.results} aria-label={pt ? 'Resultados da busca' : 'Search results'}>{current.players.map(player => <li key={player.slug}>
          <UiButton variant="selection" type="button" disabled={pending || active.includes(player.slug)} onClick={() => choose(player)} className={styles.result}>
            <PlayerImage locale={locale} src={player.image} alt={player.name} width={48} height={48} className={styles.resultPhoto} fallbackClassName={styles.resultPhoto} />
            <span className={styles.resultCopy}><strong>{player.name}</strong><span>{player.club ?? (pt ? 'Clube não informado' : 'Club unavailable')} · {displayPosition(player.position, locale)}{player.overall !== null ? ` · OVR EA ${player.overall}` : ''}</span>
              {active.includes(player.slug) && <span>{pt ? 'Já selecionado' : 'Already selected'}</span>}</span>
          </UiButton></li>)}</ul>}
      {current && !current.error && current.totalPages > 1 && <div className={styles.pagination}>
        <UiButton type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>{pt ? 'Anterior' : 'Previous'}</UiButton>
        <span>{page}/{current.totalPages}</span><UiButton type="button" disabled={page >= current.totalPages} onClick={() => setPage(value => value + 1)}>{pt ? 'Próxima' : 'Next'}</UiButton>
      </div>}
    </form>}
  </section>
}
