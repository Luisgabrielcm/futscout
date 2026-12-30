import Link from 'next/link'
import type { Locale } from '../../lib/i18n'
import type { Player } from '../../types/player'
import { displayPosition } from '../../lib/i18n/presentation'
import CatalogViews from './CatalogViews'
import PlayerImage from './PlayerImage'

/** Selecting a search result keeps the comparison picker action in either view. */
export default function PlayerPickerResults({ players, locale, context, href }: {
  players: Player[]; locale: Locale; context: 'GAME' | 'REAL'; href: (player: Player) => string
}) {
  if (!players.length) return <p className="playersEmpty">{locale === 'pt' ? 'Nenhum jogador encontrado' : 'No players found'}</p>
  const identity = (player: Player) => <Link prefetch={false} href={href(player)} className="catalogRowIdentity">
    <PlayerImage locale={locale} src={player.image} alt={player.name} width={48} height={48}
      className="pickerPlayerPhoto" fallbackClassName="pickerPlayerPhoto" />
    <span><strong>{player.name}</strong><span>{displayPosition(player.position, locale)}{context === 'GAME' ? ` · ${player.baseOverall}` : ''}{player.club ? ` · ${player.club.name}` : ''}</span></span>
  </Link>
  return <CatalogViews locale={locale} configurableColumns={false} cardsClassName="comparisonPickerCards"
    cards={<ul className="comparisonPickerResults" aria-label={locale === 'pt' ? 'Resultados da busca' : 'Search results'}>
      {players.map(player => <li key={player.id}>{identity(player)}</li>)}
    </ul>}
    list={<table className="catalogTable"><thead><tr><th scope="col">{locale === 'pt' ? 'Jogador' : 'Player'}</th></tr></thead>
      <tbody>{players.map(player => <tr key={player.id}><td>{identity(player)}</td></tr>)}</tbody></table>} />
}
