import { realCompetitionLeagueForClub } from "../lib/clubCompetitionIdentity"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import "server-only"
import { prisma } from "../lib/prisma"
import { readPublishedClubCompetition } from "./clubCompetitionProjection"

export async function getClubCompetition(leagueId: string, clubId: string, providerTeamId: number | null) {
  if (providerTeamId === null || !Number.isSafeInteger(providerTeamId) || providerTeamId <= 0) return null
  try {
    const realLeagueId = realCompetitionLeagueForClub(clubId,providerTeamId,leagueId)
    const data = await prisma.$transaction(tx => readPublishedClubCompetition(tx, realLeagueId, clubId, providerTeamId), { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 8000 })
    if (!data) return null
    const assets = await getBrandAssetsForEntities({leagueIds:[data.league.id]})
    return {...data,league:{...data.league,asset:assets.leagues.get(data.league.id)??null}}
  } catch (error) {
    // Additive tables are not installed yet: public page remains available, with an unavailable state.
    if (error && typeof error === "object" && "code" in error && error.code === "P2021") return null
    throw error
  }
}
