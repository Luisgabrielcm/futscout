import { projectPublicRead, publicReadTemporalDeadline } from './publicReadProjection.server'
import { realCompetitionLeagueForClub } from "../lib/clubCompetitionIdentity"
import { getBrandAssetsForEntities } from "./brandAssetReadService"
import "server-only"
import { prisma } from "../lib/prisma"
import { missingClubCompetitionTable, readPublishedClubCompetition } from "./clubCompetitionProjection"

export async function getClubCompetition(leagueId: string, clubId: string, providerTeamId: number | null) {
  return projectPublicRead('competition:primary',[leagueId,clubId,providerTeamId,new Date().toISOString().slice(0,16)],()=>uncachedgetClubCompetition(leagueId,clubId,providerTeamId),publicReadTemporalDeadline)
}

async function uncachedgetClubCompetition(leagueId: string, clubId: string, providerTeamId: number | null) {
  if (providerTeamId === null || !Number.isSafeInteger(providerTeamId) || providerTeamId <= 0) return null
  try {
    const realLeagueId = realCompetitionLeagueForClub(clubId,providerTeamId,leagueId)
    const selected = await prisma.$transaction(tx => readPublishedClubCompetition(tx, realLeagueId, clubId, providerTeamId), { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 8000 })
    if (!selected) return null
    const { league, hasCatalogLeague, edition, season, providerLeagueId, fetchedAt, groups, fixtures } = selected
    const assets = await getBrandAssetsForEntities({leagueIds:[league.id]})
    return {hasCatalogLeague,edition,season,providerLeagueId,fetchedAt,groups,fixtures,
      league:{...league,asset:assets.leagues.get(league.id)??null}}
  } catch (error) {
    // Additive tables are not installed yet: public page remains available, with an unavailable state.
    if (missingClubCompetitionTable(error)) return null
    throw error
  }
}
