import "server-only"
import { cache } from "react"
import { prisma } from "../lib/prisma"
import { nationalityKey } from "../lib/connectedNavigation"
import { selectedEaCatalog } from "../lib/selectedEaCatalog.server"
import { jointReadConfiguration } from "../lib/jointTransferContexts"
import { projectRealStatistics } from "../lib/realStatistics"
import { verifyRealStatisticEvidence } from "../lib/realStatisticDigest.server"
import { documentedRealNationalRepresentation, seniorNationalCompetitionIds } from "../lib/playerTeamEvidence"
import worldCup from "../lib/openFootballNational2026.json"
import { jointNationalMembershipCte } from "./jointNationalTeams.server"

type NationalRoster = { name: string; playerIds: string[] }

export const getGameNationalRoster = cache(async (teamId: string, country: string): Promise<NationalRoster | null> => {
  const selected = Object.entries(selectedEaCatalog()?.players ?? {})
  const authoritative = new Set(selected.filter(([, row]) => row.gameNationalTeams !== undefined).map(([eaId]) => eaId))
  const native = selected.flatMap(([, row]) => {
    const team = row.available && row.gameNationalTeams?.find(team => team.eaTeamId === teamId)
    return team && nationalityKey(team.name) === country ? [{ id: row.playerId, name: team.name }] : []
  })

  if (selected.length && selected.every(([, row]) => !row.available || row.gameNationalTeams !== undefined)) {
    return native.length ? { name: native[0].name, playerIds: native.map(row => row.id) } : null
  }

  const joint = jointReadConfiguration(process.env)
    ? await (await import("./jointTransferRead.server")).readJointTransferSelections() : new Map()
  const legacy = await prisma.$queryRaw<{ id: string; eaId: string; name: string | null }[]>`
    ${jointNationalMembershipCte(joint)}
    SELECT DISTINCT p.id, m."eaId", COALESCE(t.name, (
      SELECT j.name FROM joint_links j WHERE j."eaTeamId" = m."eaTeamId" LIMIT 1
    )) AS name
    FROM membership m
    JOIN "Player" p ON p."externalId" = m."eaId" AND p."eaImportVisibility" = 'PUBLIC'
    LEFT JOIN "NationalTeam" t ON t."eaTeamId" = m."eaTeamId"
    WHERE m."eaTeamId" = ${teamId}
  `
  const eligible = legacy.filter(row => !authoritative.has(row.eaId) && nationalityKey(row.name) === country)
  const name = native[0]?.name ?? eligible[0]?.name
  return name ? { name, playerIds: [...new Set([...native, ...eligible].map(row => row.id))] } : null
})

export const getRealNationalRoster = cache(async (country: string): Promise<NationalRoster | null> => {
  const cupPlayers = Object.values(worldCup.entries).filter(row => nationalityKey(row.country) === country)
  const statWhere = { apiLeagueId: { in: seniorNationalCompetitionIds }, appearances: { gt: 0 } }
  const candidates = await prisma.player.findMany({
    where: { eaImportVisibility: "PUBLIC", OR: [
      { id: { in: cupPlayers.map(row => row.playerId) } },
      { realLifeStats: { some: statWhere } },
    ] },
    select: { id: true, externalId: true, dateOfBirth: true, realLifeStats: { where: statWhere } },
  })
  const matches = candidates.flatMap(player => {
    const { cup, appearances } = documentedRealNationalRepresentation({
      id: player.id, eaId: player.externalId, dateOfBirth: player.dateOfBirth?.toISOString().slice(0, 10),
    }, projectRealStatistics(player.realLifeStats.map(row => ({ ...row, evidenceVerified: verifyRealStatisticEvidence(row) }))))
    const name = cup?.country ?? appearances.find(row => nationalityKey(row.teamName) === country)?.teamName
    return name && nationalityKey(name) === country ? [{ id: player.id, name }] : []
  })
  return matches.length ? { name: matches[0].name, playerIds: matches.map(row => row.id) } : null
})
