import 'server-only'
import type { Prisma } from '../app/generated/prisma/client'
import { readFC27EconomicBatch } from './fc27EconomicRead.server'
import { readManualEconomics, manualWage } from './adminEconomic.server'
import type { CatalogEconomics } from '../lib/fc27CatalogEconomics'
import { projectFC27PublicEconomics } from '../lib/fc27PublicProjection'
import { readResearchEconomics } from './researchEconomicRead.server'
import { researchWage } from '../lib/researchEconomic'
import { readGenericGameWage } from '../lib/genericGameWage.server'
import type { GenericGameWageBinding } from '../lib/genericGameWage'
import { readRealEconomicGapReference, readReviewedRealClub } from './realEconomicGapReferences.server'
import { realPublicEconomics } from '../lib/realPublicEconomics'
import { selectedEaPlayer } from '../lib/selectedEaCatalog.server'

export async function readCatalogEconomics(tx: Prisma.TransactionClient, players: readonly ({ id: string; retiredConfirmed?: boolean; gameEconomicsExcluded?: boolean; freeAgentConfirmed?: boolean; confirmedRealClub?: string | null; realState?: string } & Partial<GenericGameWageBinding>)[],
  context: 'GAME' | 'REAL', locale: 'pt' | 'en' = 'pt') {
  const result = new Map<string, CatalogEconomics>()
  for (let start = 0; start < players.length; start += 5000) {
    const batch = players.slice(start, start + 5000), ids = batch.map(p => p.id)
    // Sequential on the same repeatable-read snapshot. Failure never substitutes Game for an unread Real record.
    const game = await readFC27EconomicBatch(tx, ids, context)
    const manual = await readManualEconomics(ids, true, tx)
    const research = await readResearchEconomics(ids, tx, true)
    const pending = new Map<string, Parameters<typeof realPublicEconomics>[0]>()
    for (const p of batch) {
      const wage = manualWage(p.id, manual.get(p.id)) ?? researchWage(p.id, research.get(p.id)) ??
        (p.name && p.position && p.officialOverall && p.dateOfBirth && p.club !== undefined ? readGenericGameWage(p as GenericGameWageBinding, context) : undefined)
      const project = (career: Parameters<typeof projectFC27PublicEconomics>[1]) =>
        projectFC27PublicEconomics(context, career, manual.get(p.id), research.get(p.id), wage,
          p.id, locale, p.retiredConfirmed, p.gameEconomicsExcluded, p.freeAgentConfirmed)
      if (context === 'GAME') {
        result.set(p.id, project(game.get(p.id)))
        continue
      }
      const realInput = {
        id: p.id, locale, manual: manual.get(p.id), research: research.get(p.id), wage,
        game: game.get(p.id), selected: p.dateOfBirth ? selectedEaPlayer(p) : null,
        references: readRealEconomicGapReference(p.id, p.externalId, locale, p.dateOfBirth?.toISOString().slice(0, 10)),
        reviewed: readReviewedRealClub({ id: p.id, eaId: p.externalId, dateOfBirth: p.dateOfBirth?.toISOString().slice(0, 10) }),
        confirmedRealClub: p.confirmedRealClub, retired: p.retiredConfirmed, freeAgent: p.freeAgentConfirmed,
      }
      const economic = realPublicEconomics(realInput)
      if ('needsGameFallback' in economic && economic.needsGameFallback) pending.set(p.id, realInput)
      result.set(p.id, economic)
    }
    if (pending.size) {
      const fallback = await readFC27EconomicBatch(tx, [...pending.keys()], 'GAME')
      for (const [id, input] of pending) result.set(id, realPublicEconomics({ ...input, gameFallback: fallback.get(id) }))
    }
  }
  return result
}
