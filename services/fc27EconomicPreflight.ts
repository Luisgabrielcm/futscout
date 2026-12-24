import type { PrismaClient } from '../app/generated/prisma/client'
import { createHash } from 'node:crypto'
import { withPrismaReadOnly } from '../lib/prismaReadOnly'
import { prepareFC27Writes } from './fc27EconomicPreparation'
import { FC27_POLICY, type CatalogIdentity, type SaveEconomicRow } from '../lib/fc27Economics'

const digest = (rows: unknown) => createHash('sha256').update(JSON.stringify(rows, (_, v) => typeof v === 'bigint' ? v.toString() : v)).digest('hex')
// Connection supplied by operator; no .env loader, inferred destination, writes or retries.
// The Console-issued connection must separately be attested to this exact ID.
export async function preflightFC27(db: Pick<PrismaClient, '$transaction'>, rows: readonly SaveEconomicRow[],
  destination: { databaseId: string; consoleEvidenceRef: string }, approvedIdentities?: readonly CatalogIdentity[]) {
  if (destination.databaseId !== 'rknsog8tmbl5u4xqbogxfux5' || !destination.consoleEvidenceRef.trim())
    throw Error('FC27_PRODUCTION_DESTINATION_UNVERIFIED')
  return withPrismaReadOnly(db, async tx => {
    const catalog = await tx.player.findMany({ orderBy: { id: 'asc' }, select: {
      id: true, externalId: true, dateOfBirth: true, apiFootballId: true, marketValue: true, marketCurrency: true } })
    const currents = await tx.playerEconomicCurrent.findMany({ where: { field: 'MARKET_VALUE' },
      orderBy: [{ playerId: 'asc' }, { field: 'asc' }], include: { observation: { include: { state: true } } } })
    const manual = await tx.$queryRaw<Array<{ playerId: string; section: string; revision: number; payload: unknown }>>`
      SELECT h."playerId",h.section,h.revision,r.payload FROM "AdminEconomicHead" h
      JOIN "AdminEconomicRevision" r ON r.id=h."revisionId" ORDER BY h."playerId",h.section`
    const approved = new Map(approvedIdentities?.map(p => [p.id, p]) ?? [])
    if (approvedIdentities && approved.size !== approvedIdentities.length) throw Error('FC27_APPROVED_IDENTITY_DUPLICATE')
    const catalogInput = catalog.map(p => ({ id: p.id, externalId: p.externalId,
      birthDate: p.dateOfBirth?.toISOString().slice(0, 10) ?? null, hasRealIdentity: p.apiFootballId !== null }))
      .map(p => {
        const proof = approved.get(p.id)
        if (!proof) return p
        if (proof.externalId !== p.externalId || proof.birthDate !== p.birthDate) throw Error('FC27_APPROVED_IDENTITY_BINDING_CHANGED')
        approved.delete(p.id)
        return { ...p, realIdentityEvidence: proof.realIdentityEvidence, saveBirthException: proof.saveBirthException }
      })
    if (approved.size) throw Error('FC27_APPROVED_IDENTITY_MISSING')
    const prepared = prepareFC27Writes(rows, catalogInput, FC27_POLICY)
    return { destination, databaseReadOnly: true, catalogPlayers: catalog.length, identityClasses: prepared.counts,
      protectedHashes: { legacyMarket: digest(catalog.map(p => ({ id: p.id, value: p.marketValue, currency: p.marketCurrency }))),
        marketCurrents: digest(currents), existingRealHeads: digest(manual), identities: digest(catalogInput) },
      ready: false, writesExecuted: 0, approvedIdentityManifestUsed: !!approvedIdentities,
      blockers: ['COMMERCIAL_CLEARANCE_AND_EXECUTION_BASELINE_REQUIRED',
        ...(!approvedIdentities ? ['APPROVED_V3_IDENTITY_MANIFEST_REQUIRED'] : [])],
      evidenceScope: approvedIdentities ? 'V3 proofs bound to current canonical EA ID/DOB; retirement pins and execution heads still require confirmation.' :
        'Existing Real links only; no unprovided proof, DOB correction, retirement or identity creation is inferred.' }
  })
}
