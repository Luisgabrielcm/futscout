import { hasCompletionClause, readCompletionClause } from '../lib/economicData/ownerEconomicCompletion'
import 'server-only'
import { FC27_BIRTH_REFERENCE_POLICY, samePersonBirthProof } from '../lib/fc27BirthReferencePolicy'
import { FC27_EA_IDENTITY_POLICY } from '../lib/fc27EaIdentityPolicy'
import {FC27_PRIORITY_POLICY} from '../lib/fc27PriorityPolicy'
import { careerView, FC27_POLICY, FC27_SAVE_SHA, FC27_SALARY_POLICY_VERSION, fc27PublicationReady } from '../lib/fc27Economics'
import { withPrismaReadOnly,withReadOnlySnapshot,READ_ONLY_SNAPSHOT_OPTIONS } from '../lib/prismaReadOnly'
import type { Prisma } from '../app/generated/prisma/client'
import type { CareerEconomicView, FC27Gate } from '../lib/fc27Economics'
import { selectedEaPlayer } from '../lib/selectedEaCatalog.server'
import {isPublicReadClient} from '../lib/publicReadClientIdentity'
import type {Prisma as JoinedPrisma} from '../app/generated/prismaJoined/client'

const economicInputFields={playerId:true,providerPlayerId:true,field:true,amount:true,currency:true,period:true,presence:true,status:true,
  confidence:true,matchState:true,contractUntil:true,datePrecision:true,metadata:true} as const

// Disabled policy returns before opening any database connection. No filesystem
// datasets, source paths or proprietary raw exports enter a browser bundle.
export async function readFC27Economics(playerId: string, context: 'GAME' | 'REAL') {
  if (!fc27PublicationReady(FC27_POLICY)) return undefined
  const { prisma } = await import('../lib/prisma')
  return (await readPublishedFC27EconomicBatch(prisma, [playerId], context)).get(playerId)
}

// Release the pooled connection before applying identity, provenance and Career policies.
// The rows and completion pins still come from one read-only snapshot.
export async function readPublishedFC27EconomicBatch(db: Parameters<typeof withPrismaReadOnly>[0],
  playerIds: readonly string[], context: 'GAME' | 'REAL') {
  if (!fc27PublicationReady(FC27_POLICY) || !playerIds.length) return new Map<string, CareerEconomicView>()
  if(playerIds.length>5000)throw Error('FC27_READ_BATCH_LIMIT')
  const joined=isPublicReadClient(db)?await (await import('./relationalRead.server')).relationalReadClient(new Set(playerIds).size):undefined
  const inputs = joined
    ? await withReadOnlySnapshot<Awaited<ReturnType<typeof readJoinedEconomicInputs>>,JoinedPrisma.TransactionClient>(
      run=>joined.$transaction(run,READ_ONLY_SNAPSHOT_OPTIONS),tx=>readJoinedEconomicInputs(tx,playerIds,context))
    : await withPrismaReadOnly(db, tx => readEconomicInputs(tx, playerIds, context))
  return projectEconomicInputs(inputs, context, FC27_POLICY, FC27_EA_IDENTITY_POLICY.enabled,
    FC27_BIRTH_REFERENCE_POLICY.enabled, FC27_PRIORITY_POLICY.enabled)
}

// Economic sorting uses a larger caller-owned snapshot that also contains the candidates and page rows.
export async function readFC27EconomicBatch(tx: Prisma.TransactionClient, playerIds: readonly string[],
  context: 'GAME' | 'REAL', gate: FC27Gate = FC27_POLICY, identityPolicyEnabled = FC27_EA_IDENTITY_POLICY.enabled,
  birthPolicyEnabled = FC27_BIRTH_REFERENCE_POLICY.enabled, priorityPolicyEnabled = FC27_PRIORITY_POLICY.enabled) {
  if (!fc27PublicationReady(gate) || !playerIds.length) return new Map<string, CareerEconomicView>()
  return projectEconomicInputs(await readEconomicInputs(tx, playerIds, context), context, gate,
    identityPolicyEnabled, birthPolicyEnabled, priorityPolicyEnabled)
}

async function readEconomicInputs(tx: Prisma.TransactionClient, playerIds: readonly string[], context: 'GAME' | 'REAL') {
  if (playerIds.length > 5000) throw Error('FC27_READ_BATCH_LIMIT')
  const players = await tx.player.findMany({ where: { id: { in: [...playerIds] } }, select: { id: true, externalId: true, dateOfBirth: true, clubId: true } })
  const scopedPlayers = players.filter(p => hasCompletionClause(p.id, context))
  const completionPins = scopedPlayers.length ? await tx.playerClubContextSelection.findMany({ where: { eaPlayerId: { in: scopedPlayers.map(p => p.externalId!).filter(Boolean) } }, select: { eaPlayerId: true, revisionId: true, version: true, revision: { select: { contentHash: true } } } }) : []
  // Avoid the btree multi-ANY omission observed on PostgreSQL 17.2; 17.3 documents
  // the matching fix: https://www.postgresql.org/docs/release/17.3/ . Keep the
  // same field restriction below, without another SQL array predicate.
  const allRows = await tx.playerEconomicState.findMany({ where: { playerId: { in: [...playerIds] }, provider: 'FC27_CAREER', context: 'EA_CAREER',
      snapshotVersion: 'economico-a-v1' },
      select: economicInputFields })
  return { players, completionPins, allRows }
}

async function readJoinedEconomicInputs(tx:JoinedPrisma.TransactionClient,playerIds:readonly string[],context:'GAME'|'REAL') {
  const pins=playerIds.some(id=>hasCompletionClause(id,context))
  const pinRead={select:{eaPlayerId:true,revisionId:true,version:true,revision:{select:{contentHash:true}}}} as const
  const select={
    id:true,externalId:true,dateOfBirth:true,clubId:true,
    economicStates:{where:{provider:'FC27_CAREER',context:'EA_CAREER',snapshotVersion:'economico-a-v1'},select:economicInputFields},
  } as const
  type Inputs=Awaited<ReturnType<typeof readEconomicInputs>>
  const args={relationLoadStrategy:'join' as const,where:{id:{in:[...playerIds]}}}
  const rows:(Inputs['players'][number]&{economicStates:Inputs['allRows'];clubContextSelection?:Inputs['completionPins'][number]|null})[]=pins
    ? await tx.player.findMany({...args,select:{...select,clubContextSelection:pinRead}})
    : await tx.player.findMany({...args,select})
  return {
    players:rows.map(({id,externalId,dateOfBirth,clubId})=>({id,externalId,dateOfBirth,clubId})),
    allRows:rows.flatMap(row=>row.economicStates),
    completionPins:rows.flatMap(row=>hasCompletionClause(row.id,context)&&row.clubContextSelection?[row.clubContextSelection]:[]),
  }
}

function projectEconomicInputs({ players, completionPins, allRows }: Awaited<ReturnType<typeof readEconomicInputs>>,
  context: 'GAME' | 'REAL', gate: FC27Gate, identityPolicyEnabled: boolean, birthPolicyEnabled: boolean, priorityPolicyEnabled: boolean) {
  const result = new Map<string, CareerEconomicView>()
  const byPlayer = new Map<string, typeof allRows>()
  const permittedFields = new Set(['WAGE_WEEKLY', 'CONTRACT_UNTIL', 'RELEASE_CLAUSE'])
  for (const row of allRows) {
    if (!permittedFields.has(row.field)) continue
    const list = byPlayer.get(row.playerId) ?? []; list.push(row); byPlayer.set(row.playerId, list)
  }
  for (const p of players) {
    if (!p.externalId || !/^[1-9]\d*$/.test(p.externalId)) continue
    const rows = (byPlayer.get(p.id) ?? []).filter(r => r.providerPlayerId === `EA_${p.externalId}`)
    const policies = [
      ...(priorityPolicyEnabled ? [{artifactHash:FC27_PRIORITY_POLICY.artifactHash,amendment:true,birthException:false}] : []),
      ...(birthPolicyEnabled ? [{ artifactHash: FC27_BIRTH_REFERENCE_POLICY.artifactHash, amendment: true, birthException: true }] : []),
      ...(context === 'REAL' && identityPolicyEnabled ? [{ artifactHash: FC27_EA_IDENTITY_POLICY.artifactHash, amendment: true, birthException: false }] : []),
      { artifactHash: gate.artifactHash, amendment: false, birthException: false },
    ]
    for (const policy of policies) {
      const approved = rows.filter(r => {
        const m = r.metadata as Record<string, unknown> | null
        return (!policy.amendment || m?.fc27IdentityClass === 'GAME_AND_REAL' && (policy.birthException
          ? m.fc27SourceBirthDate !== m.fc27BirthDate && typeof m.fc27BirthExceptionRef === 'string' &&
            samePersonBirthProof(m.fc27BirthExceptionRef, m.fc27RealIdentityRef)
          : m.fc27SourceBirthDate === m.fc27BirthDate && m.fc27BirthExceptionRef === 'NONE')) &&
          m?.source === 'FC27_ECONOMICO_A' && m.sourceVersion === FC27_SAVE_SHA && m.evidenceRef === policy.artifactHash &&
          m.fc27PolicyVersion === FC27_SALARY_POLICY_VERSION &&
          ['GAME_AND_REAL', 'GAME_ONLY', 'FICTIONAL_GAME_PLAYER'].includes(String(m.fc27IdentityClass)) &&
          !!p.dateOfBirth && m.fc27BirthDate === p.dateOfBirth.toISOString().slice(0, 10) &&
          typeof m.fc27SourceBirthDate === 'string' && /^\d{4}-\d\d-\d\d$/.test(m.fc27SourceBirthDate) &&
          Number.isFinite(Date.parse(m.fc27SourceBirthDate)) &&
          new Date(m.fc27SourceBirthDate).toISOString().slice(0, 10) === m.fc27SourceBirthDate &&
          (m.fc27SourceBirthDate === m.fc27BirthDate ? m.fc27BirthExceptionRef === 'NONE' :
            m.fc27IdentityClass === 'GAME_AND_REAL' && typeof m.fc27BirthExceptionRef === 'string' &&
            /^[a-f0-9]{64}$/.test(m.fc27BirthExceptionRef)) &&
          (context === 'GAME' || m.fc27IdentityClass === 'GAME_AND_REAL' &&
            typeof m.fc27RealIdentityRef === 'string' && /^[a-f0-9]{64}$/.test(m.fc27RealIdentityRef)) &&
          r.confidence === 'HIGH' && r.matchState === 'MATCHED'
      })
      const get = (field: string) => { const found = approved.filter(r => r.field === field); return found.length === 1 ? found[0] : undefined }
      const wage = get('WAGE_WEEKLY'), contract = get('CONTRACT_UNTIL'), clause = get('RELEASE_CLAUSE')
      const identityKeys = ['source', 'sourceVersion', 'evidenceRef', 'fc27PolicyVersion', 'fc27IdentityClass',
        'fc27BirthDate', 'fc27SourceBirthDate', 'fc27BirthExceptionRef', 'fc27RealIdentityRef']
      if (wage && [contract, clause].some(r => r && identityKeys.some(k =>
        (r.metadata as Record<string, unknown>)?.[k] !== (wage.metadata as Record<string, unknown>)?.[k]))) continue
      if (!wage || !contract || !clause || wage.presence !== 'VALUE' || wage.status !== 'VALID' ||
          wage.currency !== gate.currency || wage.period !== 'WEEK' ||
          contract.presence !== 'VALUE' || contract.status !== 'VALID' || contract.datePrecision !== 'YEAR' || !contract.contractUntil ||
          !(clause.presence === 'ABSENT' && clause.status === 'MISSING' && clause.amount === null ||
            clause.presence === 'VALUE' && clause.status === 'VALID' && clause.currency === gate.currency && clause.amount?.greaterThan(0))) continue
      const view = careerView({ eaId: Number(p.externalId), wageOriginalRaw: Number(wage.amount?.toString()),
        contractValidUntilRaw: contract.contractUntil.getUTCFullYear(), releaseClauseRaw: Number(clause.amount?.toString() ?? 0),
        birthDate: null, fictionalEvidence: null }, gate)
      if (view) { const ref = view.clause.status === 'UNKNOWN' ? readCompletionClause(p,view.contractYear,completionPins.find(pin => pin.eaPlayerId === p.externalId),context) : undefined; result.set(p.id,ref ? { ...view, clause: ref } : view); break }
    }
    if (context === 'GAME' && !result.has(p.id)) {
      const selected = selectedEaPlayer(p)
      if (selected?.contractUntilYear) result.set(p.id, {
        source: 'EA SPORTS FC 27', salary: null, contractYear: null,
        squadContractYear: selected.contractUntilYear, clause: { status: 'UNKNOWN', amount: null, currency: null },
      })
    }
  }
  return result
}
