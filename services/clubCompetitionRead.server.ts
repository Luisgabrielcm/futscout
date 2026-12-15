import "server-only"
import { prisma } from "../lib/prisma"
import { readPublishedClubCompetition } from "./clubCompetitionProjection"

export async function getClubCompetition(leagueId: string, clubId: string, providerTeamId: number | null) {
  if (providerTeamId === null || !Number.isSafeInteger(providerTeamId) || providerTeamId <= 0) return null
  try {
    return await prisma.$transaction(tx => readPublishedClubCompetition(tx, leagueId, clubId, providerTeamId), { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 8000 })
  } catch (error) {
    // Additive tables are not installed yet: public page remains available, with an unavailable state.
    if (error && typeof error === "object" && "code" in error && error.code === "P2021") return null
    throw error
  }
}
