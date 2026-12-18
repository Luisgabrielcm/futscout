import { createHash } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import {
  publishEaMaleBatch,
  rollbackEaMaleEntry,
  stageEaMaleBatch,
  validateEaMaleManifest,
  type EaMaleImportTarget,
  type EaMaleManifest,
} from './eaMaleImportBatches'
import type { GatewayCall } from './catalogueGateway'
import { publicationHoldFor } from '../lib/economicData/publicationHolds'

export type CatalogueWriterConfig = { project: string; target: EaMaleImportTarget }

const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const hex = /^[a-f0-9]{64}$/
const manifestDigest = (raw: string) => createHash('sha256').update(raw).digest('hex')

function manifestFrom(raw: string) {
  const manifest = JSON.parse(raw) as EaMaleManifest
  if (manifest.source?.rightsForPublicUse !== 'APPROVED' || !Array.isArray(manifest.batches) ||
    manifest.batches.length < 1 || manifest.batches.length > 10 || !Array.isArray(manifest.candidates) ||
    manifest.candidates.length > 500) throw Error('WRITER_MANIFEST_SCOPE_INVALID')
  const byId=validateEaMaleManifest(manifest)
  const batches=new Map<string, string>()
  for (const batch of manifest.batches) {
    if (!/^[A-Za-z0-9-]{1,110}$/.test(batch.id)) throw Error('WRITER_BATCH_ID_INVALID')
    for (const id of batch.eaPlayerIds) batches.set(id,batch.id)
  }
  if (byId.size !== batches.size) throw Error('WRITER_MANIFEST_MEMBERSHIP_UNPROVEN')
  return { manifest, byId, batches }
}

async function readRows(tx: PoolClient, source: ReturnType<typeof manifestFrom>) {
  const { rows } = await tx.query<{
    eaId: string; playerId: string; boundEaId: string; batchId: string; contentHash: string; status: string; visibility: string
  }>(
    'SELECT e."externalId" AS "eaId",e."playerId",e."batchId",e."contentHash",e.status,p."externalId" AS "boundEaId",p."eaImportVisibility" AS visibility ' +
    'FROM "EaMaleImportEntry" e JOIN "Player" p ON p.id=e."playerId" WHERE e."externalId"=ANY($1::text[]) ORDER BY e."externalId" FOR UPDATE OF e,p',
    [[...source.byId.keys()]],
  )
  if (rows.length !== source.byId.size || new Set(rows.map(r=>r.playerId)).size !== rows.length)
    throw Error('WRITER_STAGED_IDENTITIES_INCOMPLETE')
  for (const row of rows) {
    if (row.eaId !== row.boundEaId || row.batchId !== source.batches.get(row.eaId) ||
      row.contentHash !== source.byId.get(row.eaId)?.contentHash ||
      !['STAGED','PUBLISHED','ROLLED_BACK'].includes(row.status) ||
      row.visibility !== (row.status==='PUBLISHED'?'PUBLIC':row.status)) throw Error('WRITER_RECEIPT_MISMATCH')
  }
  return rows
}

async function journal(tx: PoolClient, release: unknown, step: string) {
  const {rows} = await tx.query('SELECT state FROM futscout_catalog."CatalogueRemoteReleaseJournal" WHERE "releaseHash"=$1 AND step=$2',[release,step])
  return rows[0]?.state
}

export function isWriterOperation(op: string) {
  return op === 'writerBind' || op === 'writerStage' || op === 'writerBindPlan' || op === 'writerResolve' || op==='writerMarketGaps' ||
    op === 'writerRows' || op === 'writerPublish' || op === 'writerRollback'
}

export async function catalogueWriterOperation(tx: PoolClient, pool: Pick<Pool,'connect'>, call: GatewayCall, config: CatalogueWriterConfig) {
  const { op, scope, actor, data, nonce } = call
  if (op==='writerResolve') {
    const ids=String(data.eaIds).split(',')
    if (new Set(ids).size!==ids.length) throw Error('WRITER_OWNER_IDS_DUPLICATED')
    const {rows}=await tx.query<{eaId:string;playerId:string;birthDate:string|null;visibility:string;batchId:string|null}>(
      'SELECT p."externalId" AS "eaId",p.id AS "playerId",p."dateOfBirth"::date::text AS "birthDate",p."eaImportVisibility" AS visibility,e."batchId" '+
      'FROM "Player" p LEFT JOIN "EaMaleImportEntry" e ON e."externalId"=p."externalId" AND e."playerId"=p.id '+
      'WHERE p."externalId"=ANY($1::text[])', [ids],
    )
    if(new Set(rows.map(row=>row.eaId)).size!==rows.length)throw Error('WRITER_OWNER_AMBIGUOUS')
    return Object.fromEntries(rows.map(({eaId,...owner})=>[eaId,owner]))
  }
  if (op==='writerMarketGaps') {
    const ids=String(data.eaIds).split(',')
    if (new Set(ids).size!==ids.length) throw Error('WRITER_OWNER_IDS_DUPLICATED')
    const {rows}=await tx.query<{eaId:string;playerId:string;birthDate:string|null}>(
      'SELECT p."externalId" AS "eaId",p.id AS "playerId",p."dateOfBirth"::date::text AS "birthDate" FROM "Player" p '+
      'WHERE p."externalId"=ANY($1::text[]) AND p."eaImportVisibility" IN (\'PUBLIC\',\'STAGED\') '+
      'AND NOT EXISTS (SELECT 1 FROM "PlayerEconomicCurrent" c WHERE c."playerId"=p.id AND c.field=\'MARKET_VALUE\')',
      [ids],
    )
    return rows.filter(({eaId,playerId})=>{
      const hold=publicationHoldFor(playerId,eaId)
      return !hold?.activityHold&&!hold?.reviewRequired
    })
  }
  if (op === 'writerStage') {
    const raw = String(data.manifest)
    const source = manifestFrom(raw)
    const batchKey = hash([data.plan,data.source,data.baseline,data.previousSelection])
    if (source.manifest.source.binarySha256 !== data.source || source.manifest.source.commit !== data.worker ||
        source.manifest.batches.some((batch,index) => batch.id !== `catalog-${batchKey}-${index+1}`))
      throw Error('WRITER_STAGE_PLAN_BINDING_MISMATCH')
    const { rowCount: inProgress } = await tx.query(
      "SELECT 1 FROM futscout_catalog.promotion_attempt WHERE scope=$1 AND state IN ('RUNNING','RECOVERY_REQUIRED') LIMIT 1", [scope],
    )
    if (inProgress) throw Error('WRITER_STAGE_PROMOTION_ALREADY_OPEN')
    for (const batch of source.manifest.batches) await stageEaMaleBatch(pool,source.manifest,batch.id,config.target,tx)
    const rows = await readRows(tx,source)
    if (rows.some(row=>row.status!=='STAGED')) throw Error('WRITER_STAGE_VISIBILITY_MISMATCH')
    return {
      stageNonce:nonce, scope, handoff:data.handoff, plan:data.plan, build:data.build, worker:data.worker,
      run:data.run, attempt:data.attempt, source:data.source, baseline:data.baseline, previousSelection:data.previousSelection,
      manifestSha256:manifestDigest(raw), players:Object.fromEntries(rows.map(row=>[row.eaId,row.playerId])),
    }
  }
  const { rows:[admission] } = await tx.query(
    'SELECT baseline,candidate FROM futscout_catalog.promotion_admission WHERE scope=$1 AND release_hash=$2 AND active FOR UPDATE',
    [scope,data.release],
  )
  if (!admission) throw Error('WRITER_RELEASE_NOT_ADMITTED')
  if (op === 'writerBind' || op === 'writerBindPlan') {
    const raw=String(data.manifest)
    const source=manifestFrom(raw)
    const release=hash([scope,[[admission.baseline,config.project,data.previousSelection],[admission.candidate,config.project,data.candidateSelection]],
      data.candidateSelection,[...source.byId.keys()].sort()])
    if (!hex.test(release) || release!==data.release) throw Error('WRITER_RELEASE_BINDING_MISMATCH')
    const found=await readRows(tx,source)
    if (found.some(row=>row.status!=='STAGED')) throw Error('WRITER_BIND_REQUIRES_STAGED_ROWS')
    let binding = raw
    if (op==='writerBindPlan') {
      const {rows:[record]} = await tx.query(
        "SELECT reply->'result' AS stage FROM futscout_catalog.gateway_request WHERE nonce=$1 AND actor=$2 AND operation='writerStage'",
        [data.stageNonce,actor],
      )
      const stage = record?.stage
      if (!stage || stage.scope !== scope || stage.handoff !== data.handoff || stage.baseline !== admission.baseline ||
          stage.previousSelection !== data.previousSelection || stage.manifestSha256 !== manifestDigest(raw) ||
          found.some(row=>stage.players?.[row.eaId]!==row.playerId))
        throw Error('WRITER_BIND_STAGE_RECEIPT_MISMATCH')
      binding = JSON.stringify({
        ...source.manifest,
        catalogueBinding: {
          handoff:stage.handoff, plan:stage.plan, build:stage.build, worker:stage.worker, run:stage.run, attempt:stage.attempt,
          source:stage.source, stageNonce:stage.stageNonce, manifestSha256:stage.manifestSha256,
          baseline:admission.baseline, candidate:admission.candidate,
          previousSelection:data.previousSelection, candidateSelection:data.candidateSelection,
        },
      })
    } else if (source.manifest.batches.some(batch=>/^catalog-[a-f0-9]{64}-[1-9]\d*$/.test(batch.id))) {
      throw Error('WRITER_BIND_PLAN_RECEIPT_REQUIRED')
    }
    await tx.query('INSERT INTO futscout_catalog.writer_manifest(scope,release_hash,manifest) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [scope,data.release,binding])
    const {rows:[registered]}=await tx.query('SELECT manifest FROM futscout_catalog.writer_manifest WHERE scope=$1 AND release_hash=$2', [scope,data.release])
    if (registered?.manifest!==binding) throw Error('WRITER_MANIFEST_REBIND_DENIED')
    return Object.fromEntries(found.map(row=>[row.eaId,row.playerId]))
  }
  const { rows:[attempt] }=await tx.query(
    "SELECT mode FROM futscout_catalog.promotion_attempt WHERE scope=$1 AND release_hash=$2 AND owner_id=$3 AND holder=$4 AND state='RUNNING' FOR UPDATE",
    [scope,data.release,data.owner,actor],
  )
  if (!attempt) throw Error('WRITER_OWNER_REQUIRED')
  const {rows:[packet]}=await tx.query('SELECT manifest FROM futscout_catalog.writer_manifest WHERE scope=$1 AND release_hash=$2',[scope,data.release])
  if (!packet) throw Error('WRITER_MANIFEST_MISSING')
  const source=manifestFrom(packet.manifest)
  const rows=await readRows(tx,source)
  if (op==='writerRows') return Object.fromEntries(rows.map(row=>[row.eaId,row.visibility]))
  if (op==='writerPublish') {
    if (attempt.mode!=='publish'||await journal(tx,data.release,'db-publish')!=='INTENT')
      throw Error('WRITER_PUBLISH_INTENT_REQUIRED')
    const approval={selectionHash:source.manifest.selectionHash,sourceBinarySha256:source.manifest.source.binarySha256,
      rightsForPublicUse:'APPROVED',undatedRosterAcknowledged:true} as const
    for (const batch of source.manifest.batches) await publishEaMaleBatch(pool,source.manifest,batch.id,config.target,approval,tx)
    return true
  }
  if (op==='writerRollback') {
    const row=rows.find(r=>r.eaId===data.eaId)
    if (!row || attempt.mode!=='rollback'||await journal(tx,data.release,'db-rollback-'+row.eaId)!=='INTENT' ||
      !['INTENT','CONFIRMED'].includes(await journal(tx,data.release,'db-publish')) ||
      (await journal(tx,data.release,'alias-publish')==='CONFIRMED' && await journal(tx,data.release,'alias-rollback')!=='CONFIRMED'))
      throw Error('WRITER_ROLLBACK_INTENT_OR_SCOPE_REQUIRED')
    await rollbackEaMaleEntry(pool,row.eaId,config.target,tx,{batchId:row.batchId,contentHash:row.contentHash})
    return true
  }
  throw Error('WRITER_COMMAND_UNKNOWN')
}


