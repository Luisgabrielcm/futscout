import type { PrismaClient } from '../app/generated/prisma/client'
import { economicFingerprint, validInstant } from '../lib/economicData/value'
import type { EconomicWrite, EconomicAuthorization } from './playerEconomicPersistence'
import { admitEconomicWrite, verifyEconomicWriteLease } from './economicWriterMaintenance'

// Bounded FC27-only extension of the economic writer. No current-selection,
// update/delete, raw INSERT, retry, implicit authorization or ambient client.
export function prepareFC27StageBatch(plans: readonly EconomicWrite[], grants: readonly EconomicAuthorization[]) {
  if (!plans.length || plans.length > 300) throw Error('FC27_STAGE_BATCH_LIMIT')
  const seen = new Set<string>(), requests = new Set<string>()
  return plans.map(original => {
    const plan = structuredClone(original), state = plan.state
    const contentHash = economicFingerprint(state)
    if (state.provider !== 'FC27_CAREER' || state.context !== 'EA_CAREER' || state.snapshotVersion !== 'economico-a-v1' ||
      !['WAGE_WEEKLY', 'CONTRACT_UNTIL', 'RELEASE_CLAUSE'].includes(state.field) || plan.selectCurrent || plan.expectedRevision !== null ||
      !plan.expectedEaId || state.providerPlayerId !== `EA_${plan.expectedEaId}` || plan.expectedBirthDate !== state.metadata.fc27BirthDate ||
      !/^\d{4}-\d\d-\d\d$/.test(plan.expectedBirthDate ?? '') || state.confidence !== 'HIGH' || state.matchState !== 'MATCHED' || state.status === 'REJECTED')
      throw Error('FC27_STAGE_BATCH_SCOPE_OR_IDENTITY')
    if (!grants.some(g => g.provider === state.provider && g.context === state.context && g.field === state.field &&
      g.evidenceRef === `fc27/${state.metadata.evidenceRef}`)) throw Error('ECONOMIC_PROVIDER_UNAUTHORIZED')
    if (!validInstant(plan.observedAt) || !/^[a-zA-Z0-9_-]{1,128}$/.test(plan.requestId) ||
      !/^[A-Z0-9_]{1,80}$/.test(plan.selectionReason) || !/^[a-zA-Z0-9._-]{1,64}$/.test(plan.policyVersion)) throw Error('ECONOMIC_PLAN_INVALID')
    const key = `${state.playerId}:${state.field}`
    if (seen.has(key) || requests.has(plan.requestId)) throw Error('FC27_STAGE_BATCH_DUPLICATE')
    seen.add(key); requests.add(plan.requestId)
    return { plan, contentHash }
  })
}

export function createFC27StageBatchWriter(client: Pick<PrismaClient, '$transaction'>, grants: readonly EconomicAuthorization[]) {
  const frozenGrants = structuredClone(grants)
  return async (plans: readonly EconomicWrite[]) => {
    const entries = prepareFC27StageBatch(plans, frozenGrants)
    return client.$transaction(async tx => {
      await admitEconomicWrite(client, tx)
      const players = await tx.player.findMany({ where: { id: { in: [...new Set(entries.map(e => e.plan.state.playerId))] } },
        select: { id: true, externalId: true, dateOfBirth: true } })
      const byPlayer = new Map(players.map(p => [p.id, p]))
      for (const { plan } of entries) {
        const p = byPlayer.get(plan.state.playerId)
        if (!p || p.externalId !== plan.expectedEaId) throw Error('ECONOMIC_EA_IDENTITY_CONFLICT')
        if (p.dateOfBirth?.toISOString().slice(0, 10) !== plan.expectedBirthDate) throw Error('ECONOMIC_BIRTH_IDENTITY_CONFLICT')
      }
      await tx.playerEconomicState.createMany({ data: entries.map(({ plan, contentHash }) => {
        const { contractUntil, providerEffectiveAt, ...rest } = plan.state
        return { ...rest, contentHash, contractUntil: contractUntil ? new Date(`${contractUntil}T00:00:00Z`) : null,
          providerEffectiveAt: providerEffectiveAt ? new Date(providerEffectiveAt) : null }
      }), skipDuplicates: true })
      const states = await tx.playerEconomicState.findMany({ where: { provider: 'FC27_CAREER', context: 'EA_CAREER',
        contentHash: { in: entries.map(e => e.contentHash) } }, select: { id: true, playerId: true, field: true, contentHash: true } })
      const byHash = new Map(states.map(s => [s.contentHash, s]))
      if (byHash.size !== entries.length || states.length !== entries.length) throw Error('ECONOMIC_STATE_READ_BACK_CONFLICT')
      const observations = entries.map(({ plan, contentHash }) => {
        const state = byHash.get(contentHash)!
        if (state.playerId !== plan.state.playerId || state.field !== plan.state.field) throw Error('ECONOMIC_STATE_READ_BACK_CONFLICT')
        return { stateId: state.id, playerId: state.playerId, field: state.field, observedAt: new Date(plan.observedAt), requestId: plan.requestId }
      })
      await tx.playerEconomicObservation.createMany({ data: observations, skipDuplicates: true })
      const persisted = await tx.playerEconomicObservation.findMany({ where: { requestId: { in: observations.map(o => o.requestId) } } })
      const byRequest = new Map(persisted.map(o => [o.requestId, o]))
      for (const expected of observations) {
        const found = byRequest.get(expected.requestId)
        if (!found || found.stateId !== expected.stateId || found.playerId !== expected.playerId || found.field !== expected.field ||
          found.observedAt.getTime() !== expected.observedAt.getTime()) throw Error('ECONOMIC_IDEMPOTENCY_CONFLICT')
      }
      await verifyEconomicWriteLease(client)
      return entries.map(({ plan, contentHash }) => ({ requestId: plan.requestId, contentHash,
        stateId: byHash.get(contentHash)!.id, observationId: byRequest.get(plan.requestId)!.id, retries: 0 as const, selectCurrent: false as const }))
    }, { isolationLevel: 'Serializable', maxWait: 5000, timeout: 30000 })
  }
}
