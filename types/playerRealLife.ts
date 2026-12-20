import type { AssetReference } from "../lib/assetPipeline"
import type { RealStatisticView } from "../lib/realStatistics"

export type RealLifeClub = {
  id: string
  slug: string
  name: string
  imageUrl: string | null
  asset?: AssetReference | null
  league: {
    id?: string
    slug: string
    name: string
    asset?: AssetReference | null
  }
}

export type PlayerRealLifeProfile = {
  dateOfBirth?: string | null
  eaId?: string | null
  clubContexts?: import("../lib/clubContexts").ClubContexts
  transferContexts?: import("../lib/jointTransferContexts").JointTransferViews
  realClubMatchShirt?: { clubId: string; number: number; date: string }
  realTeamAssets?: {
    clubId: string
    leagueId: string | null
    leagueContext: import("../lib/jointTransferContexts").BoundClub["league"]
    club: AssetReference | null
    league: AssetReference | null
  }
  realMarketValue?: ReturnType<typeof import("../lib/economicData/read").readEconomicMarketValue>
  statistics?: RealStatisticView[]
  id: string
  slug: string
  name: string
  imageUrl: string | null
  nationality: string | null
  eaCatalogClub: {
    id?: string
    slug: string
    name: string
    asset?: AssetReference | null
    league?: { id?: string; slug: string; name: string; asset?: AssetReference | null } | null
  } | null
  approvedCurrentClub: RealLifeClub | null
}
