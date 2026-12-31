"use client"

import { useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Locale } from '../../lib/i18n'
import UiButton from './UiButton'
import { useHydrationReady } from './useHydrationReady'
import { useNavigationView } from './internalNavigationStore'

const key = 'futscout:catalog-view:v1', event = 'futscout:catalog-view'
const defaults = ['position', 'age', 'club', 'overall', 'potential', 'market', 'salary']
const columns = ['position', 'age', 'nationality', 'club', 'league', 'overall', 'potential', 'market', 'salary', 'contract'] as const
const subscribe = (notify: () => void) => {
  window.addEventListener('storage', notify); window.addEventListener(event, notify)
  return () => { window.removeEventListener('storage', notify); window.removeEventListener(event, notify) }
}
const read = (storageKey: string) => { try { return localStorage.getItem(storageKey) ?? '' } catch { return '' } }
function parse(raw: string) {
  try { const value = JSON.parse(raw); return { view: value.view === 'list' ? 'list' : 'cards',
    columns: Array.isArray(value.columns) ? columns.filter(c => value.columns.includes(c)) : defaults } }
  catch { return { view: 'cards', columns: defaults } }
}
export default function CatalogViews({ locale, cards, list, kind = 'players', grouped = false, cardsClassName, configurableColumns = true }: { locale: Locale; cards: ReactNode; list: ReactNode; kind?: 'players' | 'clubs'; grouped?: boolean; cardsClassName?: string; configurableColumns?: boolean }) {
  const ready = useHydrationReady()
  const [memory, setMemory] = useState('')
  const [expanded, setExpanded] = useState(false)
  const storageKey = kind === 'clubs' ? 'futscout:club-view:v1' : key
  const raw = useSyncExternalStore(subscribe, () => read(storageKey), () => '')
  const navigationView = useNavigationView(storageKey,memory || raw,ready)
  const settings = parse(navigationView.value ?? (memory || raw)), pt = locale === 'pt'
  const labels = pt ? ['Posição', 'Idade', 'Nacionalidade', 'Clube', 'Liga', 'OVR EA', 'Potencial', 'Valor de mercado', 'Salário semanal', 'Contrato']
    : ['Position', 'Age', 'Nationality', 'Club', 'League', 'OVR EA', 'Potential', 'Market value', 'Weekly salary', 'Contract']
  function save(view: string, selected = settings.columns) {
    const next = JSON.stringify({ view, columns: selected })
    navigationView.save(next)
    try { localStorage.setItem(storageKey, next); setMemory('') } catch { setMemory(next) }
    window.dispatchEvent(new Event(event))
  }
  return <div className="catalogViews">
    <div className="catalogViewToolbar" role="group" aria-label={pt ? 'Visualização' : 'View'}>
      <UiButton type="button" variant="selection" disabled={!ready} aria-pressed={settings.view === 'cards'} onClick={() => save('cards')}>Cards</UiButton>
      <UiButton type="button" variant="selection" disabled={!ready} aria-pressed={settings.view === 'list'} onClick={() => save('list')}>{pt ? 'Lista' : 'List'}</UiButton>
      {kind === 'players' && configurableColumns && settings.view === 'list' && <details className="catalogColumns"><summary>{pt ? 'Colunas' : 'Columns'}</summary>
        <div>{columns.map((c, i) => <label key={c}><input type="checkbox" disabled={!ready} checked={settings.columns.includes(c)}
          onChange={e => save('list', e.target.checked ? [...settings.columns, c] : settings.columns.filter(item => item !== c))} />{labels[i]}</label>)}
          <button type="button" className="uiButton" disabled={!ready} onClick={() => save('list', defaults)}>{pt ? 'Restaurar padrão' : 'Restore defaults'}</button></div>
      </details>}
    </div>
    {kind === 'players' && configurableColumns && settings.view === 'list' && <button type="button" className="uiButton catalogMobileColumns" disabled={!ready} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{pt ? expanded ? "Menos colunas" : "Mais colunas" : expanded ? "Fewer columns" : "More columns"}</button>}
    {settings.view === 'cards' ? <div className={cardsClassName ?? (kind === 'clubs' ? 'directoryGrid' : grouped ? 'clubGroupedCards' : 'playersPageGrid')}>{cards}</div> :
      <div className="catalogTableScroll" data-mobile-expanded={kind === 'clubs' || expanded} data-columns={kind === 'clubs' ? undefined : settings.columns.join(' ')} role="region" aria-label={kind === 'clubs' ? (pt ? 'Lista de clubes' : 'Club list') : pt ? 'Lista de jogadores' : 'Player list'} tabIndex={0}>{list}</div>}
  </div>
}
