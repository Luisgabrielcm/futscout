import type { Prisma } from "../../app/generated/prisma/client"
import { nativeProfile } from "../nativeFc27Profile.server"

// Compact, batched relation selection. No calculation of E, clock or DB effects.
export const futscoutPotentialReadSelect = {
  select: { estimate: { select: {
    modelVersion: true, status: true, inputOverall: true, potentialRaw: true,
  } } },
} satisfies Prisma.PlayerFutscoutPotentialCurrentDefaultArgs

type CurrentRead = Prisma.PlayerFutscoutPotentialCurrentGetPayload<typeof futscoutPotentialReadSelect>

export type FutscoutPotentialRead = {
  potential: number | null
  legacyPotential: number | null
  futscoutPotential: { futurePeak: number | null; modelVersion: string; status: string } | null
  potentialReadState: "READY" | "MISSING_CURRENT" | "INVALID_CURRENT" | "UNSUPPORTED_MODEL"
}

export function readFutscoutPotential(player: {
  id?: string
  dateOfBirth?: Date | null
  externalId?: string | null
  potential: number | null
  currentFutscoutPotential?: CurrentRead | null
}, context: 'GAME' | 'REAL' = 'GAME'): FutscoutPotentialRead {
  const native = player.externalId ? nativeProfile(player.externalId, context === 'GAME' ? player : undefined) : null
  const potential = native?.eaPotential ?? player.potential
  return {
    potential, legacyPotential: player.potential, futscoutPotential: null,
    potentialReadState: potential === null ? "MISSING_CURRENT" : "READY",
  }
}
