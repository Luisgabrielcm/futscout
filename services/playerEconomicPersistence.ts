import type { PrismaClient } from "../app/generated/prisma/client"
import { economicFingerprint, normalizeEstimateAmount, validInstant, type EconomicStateInput } from "../lib/economicData/value"
import { admitEconomicWrite, verifyEconomicWriteLease } from "./economicWriterMaintenance"
import { approvedExternalReference, EXTERNAL_REFERENCE_PROVIDER } from '../lib/economicData/externalReference'
import { publicationHoldFor } from '../lib/economicData/publicationHolds'
export type EconomicAuthorization = Readonly<{ provider: string; context: EconomicStateInput["context"]; field: EconomicStateInput["field"]; evidenceRef: string }>
export type EconomicWrite = {
  state: EconomicStateInput; observedAt: string; requestId: string
  selectCurrent: boolean; expectedRevision: number | null; selectionReason: string; policyVersion: string
  expectedEaId?: string; expectedBirthDate?: string
}
/** No ambient client, API, logs or retry. Empty authorization list denies every provider. */
export function createPlayerEconomicWriter(client: Pick<PrismaClient, "$transaction">, grants: readonly EconomicAuthorization[] = [], options: { idempotentStaging?: boolean } = {}) {
  const authorized = grants.map(grant => ({ ...grant }))
  return async (plan: EconomicWrite) => {
    const state = structuredClone(plan.state)
    const contentHash = economicFingerprint(state)
    if (state.provider === EXTERNAL_REFERENCE_PROVIDER) {
      const ref = approvedExternalReference(state.playerId, plan.expectedEaId, contentHash, plan.policyVersion)
      const hold = publicationHoldFor(state.playerId, plan.expectedEaId)
      if (!ref || ref.birthDate !== plan.expectedBirthDate || state.field !== 'MARKET_VALUE' || state.context !== 'REAL_WORLD' ||
        !plan.selectCurrent || plan.expectedRevision !== null || hold?.reviewRequired || hold?.activityHold)
        throw Error('ECONOMIC_EXTERNAL_REFERENCE_SCOPE_OR_CURRENT_CONFLICT')
    }
    if (state.provider === 'FC27_CAREER' && (plan.selectCurrent || !plan.expectedEaId ||
      state.providerPlayerId !== `EA_${plan.expectedEaId}` || plan.expectedBirthDate !== state.metadata.fc27BirthDate ||
      !/^\d{4}-\d\d-\d\d$/.test(plan.expectedBirthDate ?? '')))
      throw Error('ECONOMIC_FC27_STAGING_OR_BIRTH_BINDING_REQUIRED')
    if (state.provider === 'FUTSCOUT_VALUE' && (plan.selectCurrent || !plan.expectedEaId || state.providerPlayerId !== `EA_${plan.expectedEaId}`))
      throw Error('ECONOMIC_ESTIMATE_PUBLICATION_OR_IDENTITY_REJECTED')
    if (state.confidence !== "HIGH" || state.matchState !== "MATCHED" || state.status === "REJECTED") throw new Error("ECONOMIC_IDENTITY_REJECTED")
    if (!authorized.some(grant => grant.provider === state.provider && grant.context === state.context && grant.field === state.field && /^[a-zA-Z0-9._/-]{1,160}$/.test(grant.evidenceRef))) throw new Error("ECONOMIC_PROVIDER_UNAUTHORIZED")
    if (!validInstant(plan.observedAt) || !/^[a-zA-Z0-9_-]{1,128}$/.test(plan.requestId) ||
        !/^[A-Z0-9_]{1,80}$/.test(plan.selectionReason) || !/^[a-zA-Z0-9._-]{1,64}$/.test(plan.policyVersion) ||
        (plan.expectedRevision !== null && (!Number.isSafeInteger(plan.expectedRevision) || plan.expectedRevision < 1))) throw new Error("ECONOMIC_PLAN_INVALID")
    const command = { ...plan }
    return client.$transaction(async tx => {
      await admitEconomicWrite(client, tx)
      if (command.expectedEaId) {
        const player = await tx.player.findUnique({ where: { id: state.playerId },
          select: { externalId: true, ...(command.expectedBirthDate ? { dateOfBirth: true } : {}) } })
        if (!player || player.externalId !== command.expectedEaId) throw Error('ECONOMIC_EA_IDENTITY_CONFLICT')
        if (command.expectedBirthDate && (!player.dateOfBirth ||
          player.dateOfBirth.toISOString().slice(0, 10) !== command.expectedBirthDate)) throw Error('ECONOMIC_BIRTH_IDENTITY_CONFLICT')
      }
      if (options.idempotentStaging) {
        if (command.selectCurrent) throw Error('ECONOMIC_IDEMPOTENT_MODE_IS_STAGE_ONLY')
        const existing = await tx.playerEconomicObservation.findUnique({ where: { requestId: command.requestId } })
        if (existing) {
          const prior = await tx.playerEconomicState.findUnique({ where: { id: existing.stateId } })
          if (!prior || prior.contentHash !== contentHash || existing.playerId !== state.playerId || existing.field !== state.field ||
              existing.observedAt.getTime() !== Date.parse(command.observedAt)) throw Error('ECONOMIC_IDEMPOTENCY_CONFLICT')
          if (state.provider === 'FUTSCOUT_VALUE' && (prior.amount === null || normalizeEstimateAmount(prior.amount.toString()) !== state.amount))
            throw Error('ECONOMIC_EXACT_AMOUNT_READ_BACK_CONFLICT')
          const current = await tx.playerEconomicCurrent.findUnique({ where: { playerId_field: { playerId: state.playerId, field: state.field } } })
          await verifyEconomicWriteLease(client)
          return { stateId: prior.id, observationId: existing.id, current, retries: 0 as const }
        }
      }
      const { providerEffectiveAt, contractUntil, ...scalars } = state
      const key = { playerId: state.playerId, provider: state.provider, providerPlayerId: state.providerPlayerId,
        context: state.context, field: state.field, snapshotVersion: state.snapshotVersion, contentHash }
      let persisted = await tx.playerEconomicState.findUnique({ where: { economicStateKey: key } })
      if (!persisted) persisted = await tx.playerEconomicState.create({ data: { ...scalars, contentHash,
        providerEffectiveAt: providerEffectiveAt ? new Date(providerEffectiveAt) : null,
        contractUntil: contractUntil ? new Date(`${contractUntil}T00:00:00Z`) : null } })
      if (state.provider === 'FUTSCOUT_VALUE' && (persisted.amount === null || normalizeEstimateAmount(persisted.amount.toString()) !== state.amount))
        throw Error('ECONOMIC_EXACT_AMOUNT_READ_BACK_CONFLICT')
      // Every successful consultation is preserved, including repeated confirmations.
      const observation = await tx.playerEconomicObservation.create({ data: {
        stateId: persisted.id, playerId: state.playerId, field: state.field,
        observedAt: new Date(command.observedAt), requestId: command.requestId,
      } })
      let current = await tx.playerEconomicCurrent.findUnique({ where: { playerId_field: { playerId: state.playerId, field: state.field } } })
      if (command.selectCurrent) {
        if ((current?.revision ?? null) !== command.expectedRevision) throw new Error("ECONOMIC_CAS_CONFLICT")
        const data = { observationId: observation.id, selectedAt: new Date(command.observedAt), selectionReason: command.selectionReason, policyVersion: command.policyVersion }
        if (!current) current = await tx.playerEconomicCurrent.create({ data: { ...data, playerId: state.playerId, field: state.field, revision: 1 } })
        else {
          const result = await tx.playerEconomicCurrent.updateMany({ where: { playerId: state.playerId, field: state.field, revision: command.expectedRevision! }, data: { ...data, revision: { increment: 1 } } })
          if (result.count !== 1) throw new Error("ECONOMIC_CAS_CONFLICT")
          current = await tx.playerEconomicCurrent.findUniqueOrThrow({ where: { playerId_field: { playerId: state.playerId, field: state.field } } })
        }
        if (current.observationId !== observation.id) throw new Error("ECONOMIC_READ_BACK_CONFLICT")
      }
      await verifyEconomicWriteLease(client)
      return { stateId: persisted.id, observationId: observation.id, current, retries: 0 as const }
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 })
  }
}
