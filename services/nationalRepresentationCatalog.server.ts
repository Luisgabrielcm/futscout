import "server-only"
import { cache } from "react"
import { prisma } from "../lib/prisma"
import { nationalityKey } from "../lib/connectedNavigation"
import { selectedEaCatalog, type SelectedEaCatalog } from "../lib/selectedEaCatalog.server"
import { jointReadConfiguration } from "../lib/jointTransferContexts"
import { projectRealStatistics } from "../lib/realStatistics"
import { verifyRealStatisticEvidence } from "../lib/realStatisticDigest.server"
import { documentedRealNationalRepresentation, seniorNationalCompetitionIds } from "../lib/playerTeamEvidence"
import worldCup from "../lib/openFootballNational2026.json"
import { jointNationalMembershipCte } from "./jointNationalTeams.server"

type NationalRoster = { name: string; playerIds: string[] }
type NativeRosterIndex = {
  authoritative: Set<string>
  complete: boolean
  teams: Map<string, Map<string, NationalRoster>>
}
const rosterIndexes = new WeakMap<SelectedEaCatalog, NativeRosterIndex>()

function nativeRosterIndex(selection: SelectedEaCatalog): NativeRosterIndex {
  const cached = rosterIndexes.get(selection)
  if (cached) return cached
  const authoritative = new Set<string>()
  const teams = new Map<string, Map<string, NationalRoster>>()
  let complete = true
  for (const [eaId, row] of Object.entries(selection.players)) {
    if (row.gameNationalTeams !== undefined) authoritative.add(eaId)
    if (!row.available) continue
    if (row.gameNationalTeams === undefined) {
      complete = false
      continue
    }
    const seen = new Set<string>()
    for (const team of row.gameNationalTeams) {
      if (seen.has(team.eaTeamId)) continue
      seen.add(team.eaTeamId)
      const country = nationalityKey(team.name)
      if (!country) continue
      const countries = teams.get(team.eaTeamId) ?? new Map<string, NationalRoster>()
      const roster = countries.get(country) ?? { name: team.name, playerIds: [] }
      roster.playerIds.push(row.playerId)
      countries.set(country, roster)
      teams.set(team.eaTeamId, countries)
    }
  }
  const index = { authoritative, complete, teams }
  rosterIndexes.set(selection, index)
  return index
}

export const getGameNationalRoster = cache(async (teamId: string, country: string, nativeOnly = false): Promise<NationalRoster | null> => {
  const selection = selectedEaCatalog()
  const index = selection && nativeRosterIndex(selection)
  const native = index?.teams.get(teamId)?.get(country)
  if (index?.complete || nativeOnly) return native ? { ...native, playerIds: [...native.playerIds] } : null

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
  const eligible = legacy.filter(row => !index?.authoritative.has(row.eaId) && nationalityKey(row.name) === country)
  const name = native?.name ?? eligible[0]?.name
  return name ? { name, playerIds: [...new Set([...(native?.playerIds ?? []), ...eligible.map(row => row.id)])] } : null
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
