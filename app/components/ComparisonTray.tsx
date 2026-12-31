"use client"

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { compareHref } from '../../lib/comparisonNavigation'
import { comparisonContext, comparisonSingleSlot } from '../../lib/comparisonFlow'
import { resumeWorkspaceArea } from '../../lib/scoutWorkspace'
import { playerCatalogContext } from '../../lib/connectedNavigation'
import type { Locale } from '../../lib/i18n'
import { usePlayerSelections, comparisonActions } from './usePlayerSelections'
import { useScoutWorkspace } from './useScoutWorkspace'
import { useComparisonIdentities } from './useComparisonIdentities'
import ComparisonPlayerIdentity from './ComparisonPlayerIdentity'
import UiButton, { buttonClass } from './UiButton'
import styles from './ComparisonFlow.module.css'

export default function ComparisonTray({ locale }: { locale: Locale }) {
  const pathname = usePathname(), params = useSearchParams(), workspace = useScoutWorkspace()
  const { ready, slugs } = usePlayerSelections('comparison'), [minimized, setMinimized] = useState(false)
  const context = comparisonContext(pathname, new URLSearchParams(params.toString()), workspace.context)
  const hidden = pathname === `/${locale}/comparar`
  const identities = useComparisonIdentities(hidden || !ready ? [] : slugs, locale, context)
  if (!ready || !slugs.length || hidden) return null
  const pt = locale === 'pt', full = slugs.length === 2
  const saved = new URLSearchParams(resumeWorkspaceArea({ ...workspace, context }, '/comparar').split('?')[1])
  const href = compareHref(locale, slugs, { context, selectionSlot: comparisonSingleSlot(saved, slugs), catalog: playerCatalogContext(params.get('catalog') ?? params.toString()) })
  return <aside className={styles.tray} aria-label={pt ? 'Comparação de jogadores' : 'Player comparison'}>
    <div className={styles.trayHeading}><strong>{pt ? 'Comparar' : 'Compare'} ({slugs.length}/2)</strong>
      {minimized && full && <Link href={href + '#comparison-results'} prefetch={false} className={buttonClass('primary', 'compact')}
        data-growth-event="compare_open">{pt ? 'Comparar agora' : 'Compare now'}</Link>}
      {minimized && !full && <span className={styles.guidance}>{pt ? 'Falta um jogador.' : 'One more player needed.'}</span>}
      <UiButton variant="ghost" size="compact" aria-expanded={!minimized} onClick={() => setMinimized(value => !value)}>
        {minimized ? (pt ? 'Expandir' : 'Expand') : (pt ? 'Minimizar' : 'Minimize')}</UiButton></div>
    {!minimized && <>
      <ul className={styles.trayPlayers}>{slugs.map((slug, index) => <li key={slug}>
        {identities.players[index] ? <ComparisonPlayerIdentity player={identities.players[index]!} locale={locale} context={context} compact />
          : <span>{identities.loading ? (pt ? 'Carregando jogador…' : 'Loading player…') : (pt ? 'Jogador indisponível' : 'Player unavailable')}</span>}
        <UiButton variant="ghost" size="compact" aria-label={`${pt ? 'Remover' : 'Remove'} ${identities.players[index]?.name ?? slug}`}
          onClick={() => comparisonActions.remove(slug)}>×</UiButton>
      </li>)}</ul>
      <p className={styles.guidance} role="status">{full ? (pt ? 'Tudo pronto para comparar.' : 'Ready to compare.') : (pt ? 'Selecione mais um jogador.' : 'Select one more player.')}</p>
      {identities.error && <p role="status">{pt ? 'Não foi possível carregar os nomes. Sua seleção foi mantida.' : 'Could not load names. Your selection is safe.'}</p>}
      <div className={styles.trayActions}><UiButton variant="ghost" size="compact" onClick={() => comparisonActions.clear()}>{pt ? 'Limpar' : 'Clear'}</UiButton>
        {!full && <Link href={href} prefetch={false} className={buttonClass('secondary', 'compact')}>{pt ? 'Escolher jogador' : 'Choose player'}</Link>}
        {full ? <Link href={href + '#comparison-results'} prefetch={false} className={buttonClass('primary', 'compact')} data-growth-event="compare_open">{pt ? 'Comparar agora' : 'Compare now'}</Link>
          : <UiButton variant="primary" size="compact" disabled>{pt ? 'Comparar agora' : 'Compare now'}</UiButton>}</div>
    </>}
  </aside>
}
