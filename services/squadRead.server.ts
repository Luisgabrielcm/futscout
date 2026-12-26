import { projectPublicRead } from './publicReadProjection.server'
import "server-only"
import { normalizePlayerSlugs, FAVORITES_LIMIT } from "../lib/playerSelections"
import { SQUAD_PLAYER_LIMIT } from "../lib/squadBuilder"
import { parseSquadMoney, squadPublishedMoney, type SquadMember } from "../lib/squadPlanning"
import { confirmedEconomicFreeAgent, zeroGameSalary } from "../lib/publicEconomicOverlay"
import { wagePresentation } from "../lib/wagePublication"
import { getContextualSelectedPlayers } from "./playerSelectionService"
import type { ScoutContext } from "../lib/scoutWorkspace"
import { squadCandidatePresentation } from "../lib/squadCandidatePresentation"
import { publicSquadFcIq } from "../lib/squadFcIq"

export async function readSquadMembers(input: unknown, locale: "pt" | "en", context: ScoutContext, lineupVersion?: string): Promise<SquadMember[]> {
  return projectPublicRead('squads:members', [input,locale,context,lineupVersion], () => uncachedReadSquadMembers(input,locale,context,lineupVersion))
}

async function uncachedReadSquadMembers(input: unknown, locale: "pt" | "en", context: ScoutContext, lineupVersion?: string): Promise<SquadMember[]> {
  const slugs = normalizePlayerSlugs(input, SQUAD_PLAYER_LIMIT)
  const result: SquadMember[] = []
  // Keep the existing bounded reader contract and limit connection pressure.
  for (let offset = 0; offset < slugs.length; offset += FAVORITES_LIMIT * 2) {
    const groups = [slugs.slice(offset, offset + FAVORITES_LIMIT), slugs.slice(offset + FAVORITES_LIMIT, offset + FAVORITES_LIMIT * 2)].filter(group => group.length)
    const batches = await Promise.all(groups.map(group => getContextualSelectedPlayers(group, FAVORITES_LIMIT, locale, context)))
    for (const player of batches.flat()) {
      const free = confirmedEconomicFreeAgent(player, context)
      const market = free ? { amount: 0, currency: "EUR" as const } : player.marketValue !== null
        ? parseSquadMoney({ amount: player.marketValue, currency: player.marketCurrency ?? "EUR" })
        : squadPublishedMoney(context === "GAME" ? player.gameMarketReference?.value : player.reviewedRealMarket?.value, locale)
      const wage = player.careerEconomicCells?.salary?.value ?? (context === "GAME" ? wagePresentation(player.wage, player.id, locale)?.value : undefined)
      const membership = context === "GAME" ? player.transferContexts?.game : player.transferContexts?.real
      const loanSalaryUnknown = membership?.loanParties && ["ACTIVE", "ACTIVE_IN_SNAPSHOT", "PENDING_VERIFICATION", "UNKNOWN"].includes(membership.loanStatus ?? "")
      result.push({ id: player.id, slug: player.slug, name: player.name, position: player.position,
        secondaryPosition: player.secondaryPosition, secondaryPositions: player.secondaryPositions,
        baseOverall: player.baseOverall, potential: player.potential, age: player.age, image: player.image,
        club: player.club, fcIq: publicSquadFcIq(player.fcIq), market,
        nativeLineupCurrent: context === "GAME" && !!lineupVersion && player.eaAvailability?.available === true && player.eaAvailability.version === lineupVersion,
        candidatePresentation: squadCandidatePresentation(player, locale, context),
        ...(loanSalaryUnknown ? { loanSalaryUnknown: true as const } : {}),
        weeklyWage: free || zeroGameSalary(player, context) ? { amount: 0, currency: "EUR" } : squadPublishedMoney(wage, locale, true) })
    }
  }
  return result
}
