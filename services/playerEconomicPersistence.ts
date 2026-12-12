import { permitsExactMarketSupersession } from '../lib/economicData/ownerEconomicCompletion'
import { decideValuePublication, EXPERIMENTAL_PUBLICATION_POLICY, type ValuePublicationInput } from '../experiments/futscout-value-v01/publication'
import { SUPPLIER_NOTICE_POLICY } from '../lib/economicData/estimatePublication'
import { canonicalEconomicDecimal } from '../lib/economicData/decimal'
import { createHash } from 'node:crypto'
import type { PrismaClient } from "../app/generated/prisma/client"
import { economicFingerprint, normalizeEstimateAmount, validInstant, type EconomicStateInput } from "../lib/economicData/value"
import { admitEconomicWrite, verifyEconomicWriteLease } from "./economicWriterMaintenance"
import { historicalProviders, historicalReference } from '../lib/economicData/historicalReference'
import { approvedDatasetReference, DATASET_REFERENCE_PROVIDER } from '../lib/economicData/datasetReference'
import { approvedExternalReference, EXTERNAL_REFERENCE_PROVIDER } from '../lib/economicData/externalReference'
import { publicationHoldFor } from '../lib/economicData/publicationHolds'
/** Select an existing eligible observation; never rewrites State or Observation.
 * Caller must durably retain the command/before-image before executing it.
 * No ambient connection, retry, override of rights, or automatic batch execution.
 */
export type CurrentSelection = {
  record: ValuePublicationInput; observationId: string; stateId: string; contentHash: string;
  before: { observationId: string; revision: number; selectedAt: Date; selectionReason: string; policyVersion: string } | null;
  selectedAt: string; operationId: string;
}
export const currentSelectionHash = (command: CurrentSelection) => createHash('sha256').update(JSON.stringify(command)).digest('hex')
export function prepareCurrentSelection(command: CurrentSelection) {
  // Never accept a previously cached eligible flag or a change to model flags.
  const record = structuredClone(command.record)
  const hold = publicationHoldFor(record.playerId, record.eaId, {
    provider: record.type === 'PROVIDER' ? 'LIVE_FOOTBALL' : 'FUTSCOUT_VALUE', contentHash: command.contentHash,
  })
  const decision = decideValuePublication({ ...record, estimateContentHash: command.contentHash, dataReview: {
    activityHold: !!(record.dataReview?.activityHold || hold?.activityHold),
    reviewRequired: !!(record.dataReview?.reviewRequired || hold?.reviewRequired),
  } }, record.type === 'FUTSCOUT_ESTIMATE' ? SUPPLIER_NOTICE_POLICY : EXPERIMENTAL_PUBLICATION_POLICY)
  if (!decision.eligible) throw Error(`ECONOMIC_PUBLICATION_BLOCKED:${decision.reasons.join(',')}`)
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(command.operationId) || !validInstant(command.selectedAt))
    throw Error('ECONOMIC_SELECTION_AUTHORIZATION')
  const frozen = structuredClone(command)
  const commandHash = currentSelectionHash(frozen)
  const reason = `PUBLIC_${commandHash}`
  return { record, decision, frozen, commandHash, reason }
}
type SelectionState = { id: string; contentHash: string; playerId: string; provider: string; field: string;
  context: string; currency: string | null; presence: string; status: string; confidence: string; matchState: string;
  amount: { toString(): string } | null }
export function inspectCurrentSelection(prepared: ReturnType<typeof prepareCurrentSelection>,
  player: { externalId: string | null } | null | undefined,
  observation: { id: string; playerId: string; field: string; state: SelectionState } | null | undefined,
  current: CurrentSelection['before']) {
  const { record, frozen, decision, commandHash, reason } = prepared, s = observation?.state
  if (player?.externalId !== record.eaId || !observation || observation.id !== frozen.observationId || observation.playerId !== record.playerId || observation.field !== 'MARKET_VALUE' ||
      !s || s.id !== frozen.stateId || s.contentHash !== frozen.contentHash || s.playerId !== record.playerId ||
      s.provider !== (record.type === 'PROVIDER' ? 'LIVE_FOOTBALL' : 'FUTSCOUT_VALUE') || s.field !== 'MARKET_VALUE' ||
      s.context !== 'REAL_WORLD' || s.currency !== 'EUR' || s.presence !== 'VALUE' || s.status !== 'VALID' ||
      s.confidence !== 'HIGH' || s.matchState !== 'MATCHED' || s.amount === null || record.valueEur === null ||
      canonicalEconomicDecimal(s.amount.toString()) !== canonicalEconomicDecimal(String(record.valueEur)))
    throw Error('ECONOMIC_SELECTION_IDENTITY_OR_STATE')
  const revision = (frozen.before?.revision ?? 0) + 1
  const owned = current?.observationId === frozen.observationId && current.revision === revision &&
    current.selectionReason === reason && current.policyVersion === decision.policyVersion && current.selectedAt.toISOString() === frozen.selectedAt
  const unchanged = frozen.before === null ? current === null : !!current &&
    current.observationId === frozen.before.observationId && current.revision === frozen.before.revision &&
    current.selectedAt.getTime() === frozen.before.selectedAt.getTime() && current.selectionReason === frozen.before.selectionReason &&
    current.policyVersion === frozen.before.policyVersion
  const reversed = frozen.before !== null && current?.observationId === frozen.before.observationId &&
    current.revision === revision + 1 && current.selectionReason === `REVERSE_${commandHash}` && current.policyVersion === decision.policyVersion
  return { revision, owned, unchanged, reversed, status: owned ? 'SELECTED' : reversed ? 'REVERSED' : unchanged ? 'BEFORE' : 'CONFLICT' }
}
export function selectExistingEconomicCurrent(client: Pick<PrismaClient, '$transaction'>, command: CurrentSelection,
  action: 'PROMOTE' | 'REVERSE' | 'INSPECT', authorization: { operationId: string; action: 'PROMOTE' | 'REVERSE' | 'INSPECT' }) {
  const prepared = prepareCurrentSelection(command)
  const { record, decision, frozen, commandHash, reason } = prepared
  if (!['PROMOTE', 'REVERSE', 'INSPECT'].includes(action) || authorization.operationId !== command.operationId || authorization.action !== action)
    throw Error('ECONOMIC_SELECTION_AUTHORIZATION')
  return client.$transaction(async tx => {
    await admitEconomicWrite(client, tx)
    // Never wait with an old Serializable snapshot. A busy key stops the caller;
    // a fresh INSPECT transaction is required after the previous writer ends.
    const lock = await tx.$queryRaw<{ admitted: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtextextended(${`value-publication:${record.playerId}`},0)) AS admitted`
    if (lock.length !== 1 || !lock[0].admitted) throw Error('ECONOMIC_SELECTION_BUSY')
    const player = await tx.player.findUnique({ where: { id: record.playerId }, select: { externalId: true } })
    const observation = await tx.playerEconomicObservation.findUnique({ where: { id: frozen.observationId }, include: { state: true } })
    const key = { playerId: record.playerId, field: 'MARKET_VALUE' }
    const current = await tx.playerEconomicCurrent.findUnique({ where: { playerId_field: key } })
    const { revision, owned, unchanged, reversed, status } = inspectCurrentSelection(prepared, player, observation, current)
    if (action === 'INSPECT') {
      await verifyEconomicWriteLease(client)
      return { status, current, commandHash }
    }
    if (action === 'PROMOTE' && (owned || unchanged && current?.observationId === frozen.observationId) || action === 'REVERSE' && (unchanged || reversed)) {
      await verifyEconomicWriteLease(client)
      return { status: 'NO_CHANGE', current, commandHash }
    }
    if (action === 'PROMOTE' ? !unchanged : !owned) throw Error('ECONOMIC_CAS_CONFLICT')
    if (action === 'PROMOTE') {
      // Never replace an existing positive supplier selection through this path.
      if (current) {
        const previous = await tx.playerEconomicObservation.findUnique({ where: { id: current.observationId }, include: { state: true } })
        if (previous?.state.provider === 'LIVE_FOOTBALL' && previous.state.amount !== null && previous.state.amount.greaterThan(0) && !permitsExactMarketSupersession(record.playerId,record.eaId,previous.state.contentHash,current.observationId,current.revision,frozen.contentHash))
          throw Error('ECONOMIC_SUPPLIER_PRECEDENCE')
      }
      const data = { observationId: frozen.observationId, revision, selectedAt: new Date(frozen.selectedAt), selectionReason: reason, policyVersion: decision.policyVersion }
      if (!current) await tx.playerEconomicCurrent.create({ data: { ...key, ...data } })
      else if ((await tx.playerEconomicCurrent.updateMany({ where: { ...key, revision: current.revision, observationId: current.observationId }, data })).count !== 1)
        throw Error('ECONOMIC_CAS_CONFLICT')
    } else if (frozen.before) {
      if ((await tx.playerEconomicCurrent.updateMany({ where: { ...key, revision, observationId: frozen.observationId, selectionReason: reason },
        data: { ...frozen.before, revision: revision + 1, selectionReason: `REVERSE_${commandHash}`, policyVersion: decision.policyVersion } })).count !== 1)
        throw Error('ECONOMIC_CAS_CONFLICT')
    } else if ((await tx.playerEconomicCurrent.deleteMany({ where: { ...key, revision, observationId: frozen.observationId, selectionReason: reason } })).count !== 1)
      throw Error('ECONOMIC_CAS_CONFLICT')
    await verifyEconomicWriteLease(client)
    return { status: action === 'PROMOTE' ? 'PROMOTED' : 'REVERSED', commandHash,
      current: await tx.playerEconomicCurrent.findUnique({ where: { playerId_field: key } }) }
  // Inspection reads a fresh snapshot AFTER acquiring the key, so a commit
  // between snapshot acquisition and lock acquisition cannot look absent.
  }, { isolationLevel: action === 'INSPECT' ? 'ReadCommitted' : 'Serializable', maxWait: 5000, timeout: 10000 })
}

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
    if (historicalProviders.includes(state.provider)) {
      const ref=historicalReference(state.playerId, plan.expectedEaId, state.provider, contentHash, plan.policyVersion)
      const hold=publicationHoldFor(state.playerId,plan.expectedEaId)
      if (!ref || ref.birthDate!==plan.expectedBirthDate || state.amount!==ref.amount || state.currency!=='EUR' || state.field!=='MARKET_VALUE' || state.context!=='REAL_WORLD' || !plan.selectCurrent || plan.expectedRevision!==null || hold?.activityHold || hold?.reviewRequired) throw Error('HISTORICAL_REFERENCE_CONFLICT')
    }
    if (state.provider === DATASET_REFERENCE_PROVIDER) {
      const ref = approvedDatasetReference(state.playerId, plan.expectedEaId, contentHash, plan.policyVersion)
      const hold = publicationHoldFor(state.playerId, plan.expectedEaId, { provider: state.provider, contentHash })
      if (!ref || ref.birthDate !== plan.expectedBirthDate || state.field !== 'MARKET_VALUE' || state.context !== 'REAL_WORLD' ||
        !plan.selectCurrent || plan.expectedRevision !== null || hold?.reviewRequired || hold?.activityHold ||
        state.currency !== 'EUR' || state.amount !== ref.amount || state.providerEffectiveAt !== null)
        throw Error('ECONOMIC_DATASET_REFERENCE_SCOPE_OR_CURRENT_CONFLICT')
    }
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
