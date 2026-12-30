import type { Player } from '../types/player'
import type { SelectedPlayer } from '../types/playerSelection'

/** Presentation contract only. Never replaces the underlying contextual player. */
export type CollectionPlayer = Pick<Player, 'id' | 'slug' | 'name' | 'age' | 'baseOverall' | 'potential' | 'marketValue'> &
  { position: string; secondaryPosition?: string | null; secondaryPositions?: string[] } & Partial<Pick<Player, 'club' | 'nationality' | 'image' | 'transferContext' |
    'eaAvailability' | 'wage' | 'gameSalaryZero' | 'gameRosterMembership' | 'careerEconomicCells' | 'clubShirtNumber' |
    'league' | 'leagueSlug' | 'leagueLogoUrl' | 'leagueAsset' | 'gameMarketReference' | 'reviewedRealMarket' |
    'transferContexts' | 'clubContexts'>>

export function collectionPlayer(player: Player | SelectedPlayer): CollectionPlayer {
  const selected = player as SelectedPlayer
  return { ...player, club: typeof player.club === 'string'
    ? { name: player.club, slug: selected.clubSlug, imageUrl: selected.clubImageUrl ?? null, asset: selected.clubAsset }
    : player.club, secondaryPositions: player.secondaryPositions ?? [], nationality: player.nationality ?? null,
    transferContext: player.transferContext ?? 'GAME' }
}
