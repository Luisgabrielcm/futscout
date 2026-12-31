"use client"

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ComparisonContext, AlternativeMode } from '../../lib/comparisonNavigation'
import type { ComparisonIdentity } from '../../lib/comparisonFlow'
import type { Locale } from '../../lib/i18n'
import { usePlayerSelections, comparisonActions } from './usePlayerSelections'
import { rememberComparisonPlayers, useComparisonIdentities } from './useComparisonIdentities'
import ComparisonPlayerIdentity from './ComparisonPlayerIdentity'
import ComparisonSearchField from './ComparisonSearchField'
import ComparisonSelection from './ComparisonSelection'
import styles from './ComparisonFlow.module.css'

type NavigationState = { catalog: string; alternatives?: AlternativeMode; statSeason?: string; statA?: string; statB?: string; statMode?: string }
export default function ComparisonPicker({ locale, context, initial, navigation, initialQuery = '', explicit = true, initialSingleSlot = 0, summaries = [] }: {
  locale: Locale; context: ComparisonContext; initial: ComparisonIdentity[]; navigation: NavigationState; initialQuery?: string
  explicit?: boolean; initialSingleSlot?: 0 | 1; summaries?: ReactNode[]
}) {
  const pt = locale === 'pt', { ready, slugs } = usePlayerSelections('comparison')
  const active = ready ? slugs : initial.map(player => player.slug), initialKey = JSON.stringify([initial.map(player => player.slug), initialSingleSlot])
  const identities = useComparisonIdentities(active, locale, context, initial)
  const [placement, setPlacement] = useState({ key: initialKey, side: initialSingleSlot })
  const remainingSide = active.length === 1 && initial.length === 2 ? initial.findIndex(player => player.slug === active[0]) : -1
  const singleSlot = remainingSide >= 0 ? remainingSide as 0 | 1 : placement.key === initialKey ? placement.side : initialSingleSlot
  const pending = ready && active.join(',') !== initial.map(player => player.slug).join(',')
  const activeKey = active.join(',')
  const [feedback, setFeedback] = useState(''), inputs = useRef<(HTMLInputElement | null)[]>([]), focusAfter = useRef<number | null>(null)
  useEffect(() => {
    if (!pending && focusAfter.current !== null) {
      inputs.current[focusAfter.current]?.focus({ preventScroll: true }); focusAfter.current = null
    }
  }, [pending, activeKey])
  function choose(index: number, player: ComparisonIdentity, expected?: string) {
    const result = comparisonActions.select(player.slug, expected, index as 0 | 1)
    if (result.status !== 'added' && result.status !== 'replaced') {
      setFeedback(result.status === 'duplicate' ? (pt ? 'Este jogador já está selecionado.' : 'This player is already selected.')
        : (pt ? 'A seleção mudou. Pesquise novamente neste campo.' : 'Selection changed. Search again in this field.'))
      return false
    }
    rememberComparisonPlayers([player], locale, context)
    setPlacement({ key: initialKey, side: result.slugs.length === 1 ? index as 0 | 1 : 0 })
    setFeedback(result.persisted ? '' : (pt ? 'Seleção mantida apenas nesta sessão: armazenamento indisponível.' : 'Selection kept for this session only: storage unavailable.'))
    focusAfter.current = result.slugs.length === 1 ? 1 - index : index
    return true
  }
  function remove(index: number, slug: string) {
    setPlacement({ key: initialKey, side: active.length === 2 ? 1 - index as 0 | 1 : 0 })
    focusAfter.current = index
    comparisonActions.remove(slug); setFeedback('')
  }
  const placed = active.length === 1 && singleSlot === 1 ? [undefined, active[0]] : active
  return <section className={styles.picker} aria-label={pt ? 'Seleção de jogadores' : 'Player selection'} aria-busy={pending}>
    <ComparisonSelection locale={locale} players={initial.map(player => player.slug)} explicit={explicit}
      context={context} catalog={navigation.catalog} selectionSlot={singleSlot} />
    <div className={styles.searchFields}>{[0, 1].map(index => {
      const slug = placed[index], player = identities.players[active.indexOf(slug ?? '')]
      return <ComparisonSearchField key={index} index={index} locale={locale} context={context} slug={slug} player={player ?? undefined}
        selected={active} ready={ready} pending={pending} initialQuery={!initial.length && index === 0 ? initialQuery : ''}
        inputRef={node => { inputs.current[index] = node }} onChoose={(candidate, expected) => choose(index, candidate, expected)}
        onRemove={() => { if (slug) remove(index, slug) }} />
    })}</div>
    <div className={styles.slots}>{[0, 1].map(index => {
      const slug = placed[index], player = identities.players[active.indexOf(slug ?? '')], initialIndex = initial.findIndex(row => row.slug === slug)
      const label = pt ? (index ? 'Segundo jogador' : 'Primeiro jogador') : (index ? 'Second player' : 'First player')
      return <section key={index} className={styles.slot} aria-label={label}>
        <h2 className="srOnly">{label}</h2>
        {player ? summaries[initialIndex] ?? <ComparisonPlayerIdentity player={player} locale={locale} context={context} summary />
          : <p className={styles.emptyIdentity}>{slug ? (identities.loading ? (pt ? 'Carregando jogador…' : 'Loading player…') : (pt ? 'Jogador indisponível' : 'Player unavailable'))
            : (pt ? 'Pesquise um jogador acima.' : 'Find a player above.')}</p>}
      </section>
    })}</div>
    {feedback && <p role="status" className={styles.guidance}>{feedback}</p>}
  </section>
}
