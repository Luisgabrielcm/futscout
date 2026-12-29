import type { Player } from '../../types/player'
import { homeRankingPlayer } from '../../lib/homeDiscovery'

// Explicit page fixture: data service behavior is tested separately with DB adapters.
export function homeDiscoveryFixture(featured: Player[] = []) {
  return { featured, rankings: { overall: featured.map(homeRankingPlayer), potential: [], market: [] },
    clubs: [], leagues: [], challenges: [] }
}
