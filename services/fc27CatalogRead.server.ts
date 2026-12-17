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

export async function readCatalogEconomics(tx: Prisma.TransactionClient, players: readonly ({ id: string; retiredConfirmed?: boolean; gameEconomicsExcluded?: boolean; freeAgentConfirmed?: boolean } & Partial<GenericGameWageBinding>)[],
  context: 'GAME' | 'REAL', locale: 'pt' | 'en' = 'pt') {
  const result = new Map<string, CatalogEconomics>()
  for (let start = 0; start < players.length; start += 5000) {
    const batch = players.slice(start, start + 5000), ids = batch.map(p => p.id)
    // Sequential on the same repeatable-read snapshot. Failure never substitutes Game for an unread Real record.
    const game = await readFC27EconomicBatch(tx, ids, context)
    const manual = await readManualEconomics(ids, true, tx)
    const research = await readResearchEconomics(ids, tx, true)
    for (const p of batch) {
      result.set(p.id, projectFC27PublicEconomics(context, game.get(p.id), manual.get(p.id), research.get(p.id),
        manualWage(p.id, manual.get(p.id)) ?? researchWage(p.id, research.get(p.id)) ??
          (p.name && p.position && p.officialOverall && p.dateOfBirth && p.club !== undefined ? readGenericGameWage(p as GenericGameWageBinding, context) : undefined),
        p.id, locale, p.retiredConfirmed, p.gameEconomicsExcluded, p.freeAgentConfirmed))
    }
  }
  return result
}
