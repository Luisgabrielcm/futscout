import 'server-only'
import type { ReactNode } from 'react'
import type { Locale } from '../../lib/i18n'
import type { Player } from '../../types/player'
import type { SelectedPlayer } from '../../types/playerSelection'
import { collectionPlayer, type CollectionPlayer } from '../../lib/playerCollection'
import { parsePlayerCatalogParams } from '../../lib/playerCatalogParams'
import CatalogViews from './CatalogViews'
import CatalogPlayerCards from './CatalogPlayerCards'
import CatalogPlayerList from './CatalogPlayerList'

/** The same page of players and actions in both views; never fetch another roster. */
export default function PlayerCollection({ players, locale, catalog = '', cards, cardsClassName, comparisonHref, comparisonReplacement }: {
  players: (Player | SelectedPlayer)[]; locale: Locale; catalog?: string; cards?: ReactNode; cardsClassName?: string
  comparisonHref?: (player: CollectionPlayer) => string | null | undefined
  comparisonReplacement?: string
}) {
  const applied = parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(catalog)))
  const rows = players.map(collectionPlayer)
  return <CatalogViews locale={locale} cardsClassName={cardsClassName}
    cards={cards ?? <CatalogPlayerCards locale={locale} players={rows} catalogContext={catalog} comparisonHref={comparisonHref} comparisonReplacement={comparisonReplacement} />}
    list={<CatalogPlayerList locale={locale} players={rows} applied={applied} catalogContext={catalog}
      sortable={false} comparisonHref={comparisonHref} comparisonReplacement={comparisonReplacement} />} />
}
