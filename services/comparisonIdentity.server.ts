import 'server-only'
import { comparisonIdentity } from '../lib/comparisonFlow'
import type { ComparisonContext } from '../lib/comparisonNavigation'
import { getPlayers } from './playerService'
import { getContextualSelectedPlayers } from './playerSelectionService'
import { normalizePlayerSlugs } from '../lib/playerSelections'

export async function searchComparisonPlayers(query: string, locale: 'pt' | 'en', context: ComparisonContext, page: number) {
  const result = await getPlayers({ search: query, membershipContext: context, page, pageSize: 12 },
    { publicSearch: true, locale, skipEconomics: true })
  return { players: result.players.map(player => comparisonIdentity(player, context)), page: result.page, totalPages: result.totalPages }
}

export async function selectedComparisonIdentities(input: string[], locale: 'pt' | 'en', context: ComparisonContext) {
  const slugs = normalizePlayerSlugs(input, 2)
  // Reuse identity and independent context projections, without Real statistics.
  const players = await getContextualSelectedPlayers(slugs, 2, locale, context)
  return players.map(player => comparisonIdentity(player, context))
}
