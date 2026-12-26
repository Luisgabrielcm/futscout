import {readClubRenewalPreflight} from './clubRenewalPreflight'
import { observeClubSnapshot } from './clubSnapshotObservation'
import { clubSnapshotGatewayOperation } from './clubSnapshotGateway'
import {clubTrophyGatewayOperation,observeClubTrophies} from './clubTrophyGateway'
import type { Pool } from 'pg'
import { createHash } from 'node:crypto'
import type { GatewayCall } from './catalogueGateway'
import { catalogueWriterOperation, isWriterOperation, type CatalogueWriterConfig } from './catalogueWriterGateway'
import { indexedCatalogueReadsEnabled } from '../lib/indexedCatalogueRead'
import { selectedEaCatalog, verifiedEaCatalogueHash } from '../lib/selectedEaCatalog.server'
import { prepareIndexedCatalogue } from './indexedCataloguePublication'

export function catalogueGatewayStore(pool: Pick<Pool,'connect'>, writer?: CatalogueWriterConfig, previewFingerprint?: string) {
  return async ({ actor, nonce, bodyHash, op, scope, data }: GatewayCall): Promise<unknown> => {
    const db = await pool.connect()
    try {
      if (previewFingerprint) {
        const allowed = ['clubRenewalPreflight','runtimeProof','observeClubSnapshot','admitClubSnapshot','clubSnapshotPublish',
          'clubSnapshotRollback','clubTrophyPublish','clubTrophyRollback','observeClubTrophies','claim','owns','step','finish','fence','reconcile']
        if (!allowed.includes(op)) throw Error('CLUB_PREVIEW_OPERATION_FORBIDDEN')
        const {rows:[identity]} = await db.query(
          'SELECT (pg_control_system()).system_identifier::text cluster, oid::text FROM pg_database WHERE datname=current_database()',
        )
        const fingerprint = createHash('sha256').update(JSON.stringify([identity.cluster,identity.oid])).digest('hex')
        if (fingerprint !== previewFingerprint) throw Error('CLUB_PREVIEW_DATABASE_MISMATCH')
      }
      if (op === 'clubRenewalPreflight') {
        if ((!writer && !previewFingerprint) || process.env.VERCEL_DEPLOYMENT_ID !== data.deployment) throw Error('CLUB_PREFLIGHT_DEPLOYMENT_MISMATCH')
        const publicScope = JSON.parse(String(data.manifest)) as {clubIds:string[];groupIds:string[]}
        const scopeHash=createHash('sha256').update(JSON.stringify(publicScope)).digest('hex')
        if(scopeHash!=='9799119636e5a6dec97b3c2e74387b79e31dbbe6635c84a0d66079a5fccdc1e3') throw Error('CLUB_SCOPE_CHANGED')
        const selected=previewFingerprint ? process.env.CLUB_PREVIEW_SELECTION : (()=>{const current=selectedEaCatalog();return current ? verifiedEaCatalogueHash(current) : undefined})()
        if(!selected) throw Error('CLUB_SELECTION_UNVERIFIED')
        const {rows:[identity]}=await db.query('SELECT (pg_control_system()).system_identifier::text cluster,oid::text FROM pg_database WHERE datname=current_database()')
        const fingerprint=createHash('sha256').update(JSON.stringify([identity.cluster,identity.oid])).digest('hex')
        const baseline=await readClubRenewalPreflight(db,{leagueId:String(data.localLeague),scope:publicScope,expectedSelection:selected,
          observeActive:async()=>({deployment:String(process.env.VERCEL_DEPLOYMENT_ID),selection:selected})})
        return {baseline,proof:{fingerprint,deployment:process.env.VERCEL_DEPLOYMENT_ID,selection:selected,scopeHash,readOnly:true}}
      }
      if (op === 'observeClubSnapshot'||op==='observeClubTrophies') {
        await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
        await db.query("SET LOCAL statement_timeout='5s'")
        const outcome = await (op==='observeClubTrophies'?observeClubTrophies:observeClubSnapshot)(db,{actor,nonce,bodyHash,op,scope,data})
        await db.query('COMMIT')
        return outcome
      }
      await db.query((op==='writerStage'||op==='clubSnapshotPublish'||op==='clubSnapshotRollback'||op==='clubTrophyPublish'||op==='clubTrophyRollback')?'BEGIN ISOLATION LEVEL SERIALIZABLE':'BEGIN')
      await db.query("SET LOCAL statement_timeout='5s'")
      await db.query("SET LOCAL lock_timeout='3s'")
      const claimed = await db.query(
        'INSERT INTO futscout_catalog.gateway_request(nonce,actor,body_hash,operation) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [nonce,actor,bodyHash,op],
      )
      if (!claimed.rowCount) {
        const existing = await db.query('SELECT reply FROM futscout_catalog.gateway_request WHERE nonce=$1 AND actor=$2 AND body_hash=$3 AND operation=$4',
          [nonce,actor,bodyHash,op])
        await db.query('COMMIT')
        return existing.rows[0]?.reply?.result ?? null
      }
      if (op === 'publicReadConfigProof') {
        if (!writer || previewFingerprint || process.env.VERCEL_DEPLOYMENT_ID !== data.deployment)
          throw Error('PUBLIC_READ_CONFIGURATION_DEPLOYMENT')
        const {verifyPublicReadConfiguration}=await import('../lib/publicReadConfiguration')
        const result={deployment:data.deployment,...verifyPublicReadConfiguration(process.env,String(data.names).split(','),String(data.expected))}
        await db.query('UPDATE futscout_catalog.gateway_request SET reply=$2 WHERE nonce=$1',[nonce,JSON.stringify({result})])
        await db.query('COMMIT')
        return result
      }
      if (op === 'publicReadPlan' || op === 'publicReadCompile') {
        if (!writer || previewFingerprint || process.env.VERCEL_DEPLOYMENT_ID !== data.deployment)
          throw Error('PUBLIC_COMPILE_DEPLOYMENT_MISMATCH')
        await (await import('./eaMaleImportBatches')).requireTarget(db,writer.target)
        // Separate from publication ownership: read preparation must never hold
        // the exclusive promotion lock while running public projection readers.
        const {rows:[lock]} = await db.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) owned',[scope+':public-read-compile'])
        if (!lock?.owned) throw Error('PUBLIC_COMPILE_BUSY')
        const {publicCompilationPlan,compilePublicReads} = await import('./publicReadCompilation.server')
        const result = op === 'publicReadPlan'
          ? await publicCompilationPlan(String(data.revision),data.cursor === 'START' ? '' : String(data.cursor),data.group as 'player'|'club'|'league'|'membership')
          : await compilePublicReads(db,String(data.revision),String(data.manifest))
        await db.query('UPDATE futscout_catalog.gateway_request SET reply=$2 WHERE nonce=$1',[nonce,JSON.stringify({result})])
        await db.query('COMMIT')
        return result
      }
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[scope])
      if (op === 'runtimeProof') {
        const names=String(data.names).split(',')
        const deployment=process.env.VERCEL_DEPLOYMENT_ID || data.deployment
        const hostname=process.env.VERCEL_URL
        if((!writer && !previewFingerprint) || new Set(names).size!==names.length) throw Error('CATALOGUE_RUNTIME_UNATTESTED')
        const missing=names.filter(name=>typeof process.env[name]!=='string')
        let projection: { selection: string; players: number } | undefined
        if (!previewFingerprint && indexedCatalogueReadsEnabled() && !missing.length) {
          if (!writer || process.env.VERCEL_DEPLOYMENT_ID !== data.deployment || hostname !== data.deploymentHost)
            throw Error('CATALOGUE_PROJECTION_DEPLOYMENT_MISMATCH')
          const selection = selectedEaCatalog()
          if (!selection) throw Error('CATALOGUE_PROJECTION_SELECTION_REQUIRED')
          const [generation] = await prepareIndexedCatalogue(db, selection)
          projection = { selection: verifiedEaCatalogueHash(selection), players: generation.rowCount }
        }
        let publicProjection: {revision:string} | undefined
        if (!previewFingerprint && process.env.FUTSCOUT_PUBLIC_PROJECTION_READS === '1' && !missing.length) {
          await db.query('SELECT futscout_read.register_public_sources()')
          const revision = await (await import('./publicReadProjection.server')).currentPublicReadRevision(db)
          if (!revision) throw Error('PUBLIC_READ_SOURCE_COVERAGE_UNVERIFIED')
          publicProjection = {revision:revision.token}
        }
        const result={deployment,hostname,missing,
          ...(previewFingerprint ? {fingerprint:previewFingerprint, selection:process.env.CLUB_PREVIEW_SELECTION} : {}),
          ...(projection ? { projection } : {}),
          ...(publicProjection ? {publicProjection} : {}),
          environmentHash:createHash('sha256').update(JSON.stringify([...names].filter(name=>!missing.includes(name)).sort())).digest('hex')}
        await db.query('UPDATE futscout_catalog.gateway_request SET reply=$2 WHERE nonce=$1',[nonce,JSON.stringify({result})])
        await db.query('COMMIT')
        return result
      }
      if (op === 'clubSnapshotPublish' || op === 'clubSnapshotRollback'||op==='clubTrophyPublish'||op==='clubTrophyRollback') {
        if (!writer && !previewFingerprint) throw Error('CATALOGUE_WRITER_DISABLED')
        const result = await (op==='clubTrophyPublish'||op==='clubTrophyRollback'?clubTrophyGatewayOperation:clubSnapshotGatewayOperation)(db, { actor, nonce, bodyHash, op, scope, data })
        await db.query('UPDATE futscout_catalog.gateway_request SET reply=$2 WHERE nonce=$1',[nonce,JSON.stringify({result})])
        await db.query('COMMIT')
        return result
      }
      if ((previewFingerprint && ['claim','owns','step','finish'].includes(op)) || op === 'step' && String(data.step).startsWith('alias-') ||
          (isWriterOperation(op) && 'release' in data)) {
        const { rows: [admission] } = await db.query(
          'SELECT data_only FROM futscout_catalog.promotion_admission WHERE scope=$1 AND release_hash=$2',
          [scope,data.release],
        )
        if (previewFingerprint) {
          if (!admission?.data_only || String(data.step ?? '').startsWith('alias-'))
            throw Error('CLUB_PREVIEW_ADMISSION_SCOPE')
        } else if (admission?.data_only) throw Error('CATALOGUE_DATA_ONLY_ADMISSION_SCOPE')
      }
      if (isWriterOperation(op)) {
        if (!writer) throw Error('CATALOGUE_WRITER_DISABLED')
        const result = await catalogueWriterOperation(db,pool,{actor,nonce,bodyHash,op,scope,data},writer)
        await db.query('UPDATE futscout_catalog.gateway_request SET reply=$2 WHERE nonce=$1',[nonce,JSON.stringify({result})])
        await db.query('COMMIT')
        return result
      }
      const key = [scope,data.release,data.owner,actor]
      let sql: string
      let params: unknown[]
      switch (op) {
        case 'admit':
          sql = 'WITH admitted AS (INSERT INTO futscout_catalog.promotion_admission(scope,release_hash,baseline,candidate,active) VALUES($1,$2,$3,$4,true) ON CONFLICT DO NOTHING RETURNING release_hash) SELECT EXISTS (SELECT 1 FROM admitted) OR EXISTS (SELECT 1 FROM futscout_catalog.promotion_admission WHERE scope=$1 AND release_hash=$2 AND baseline=$3 AND candidate=$4 AND active) AS result'
          params = [scope,data.release,data.baseline,data.candidate]
          break
        case 'admitClubSnapshot':
          if ((!writer && !previewFingerprint) || process.env.VERCEL_DEPLOYMENT_ID !== data.deployment)
            throw Error('CLUB_SNAPSHOT_ADMISSION_DEPLOYMENT_MISMATCH')
          sql = `WITH admitted AS (
            INSERT INTO futscout_catalog.promotion_admission(scope,release_hash,baseline,candidate,active,data_only)
            VALUES($1,$2,$3,$3,true,true) ON CONFLICT DO NOTHING RETURNING release_hash
          ) SELECT EXISTS (SELECT 1 FROM admitted) OR EXISTS (
            SELECT 1 FROM futscout_catalog.promotion_admission
            WHERE scope=$1 AND release_hash=$2 AND baseline=$3 AND candidate=$3 AND active AND data_only
          ) AS result`
          params = [scope,data.release,data.deployment]
          break
        case 'retire':
          sql = "WITH retired AS (UPDATE futscout_catalog.promotion_admission a SET active=false WHERE a.scope=$1 AND a.release_hash=$2 AND NOT EXISTS (SELECT 1 FROM futscout_catalog.promotion_attempt p WHERE p.scope=a.scope AND p.release_hash=a.release_hash AND p.state IN ('RUNNING','RECOVERY_REQUIRED')) RETURNING release_hash) SELECT EXISTS (SELECT 1 FROM retired) AS result"
          params = [scope,data.release]
          break
        case 'claim':
          sql = 'SELECT futscout_catalog.claim_promotion($1,$2,$3,$4,$5,$6,$7) AS result'
          params = [...key,data.mode,data.baseline,data.candidate]
          break
        case 'owns':
          sql = 'SELECT futscout_catalog.owns_promotion($1,$2,$3,$4) AS result'
          params = key
          break
        case 'step':
          sql = 'SELECT futscout_catalog.release_step($1,$2,$3,$4,$5,$6) AS result'
          params = [...key,data.step,data.transition]
          break
        case 'finish':
          sql = 'SELECT futscout_catalog.finish_promotion($1,$2,$3,$4,$5) AS result'
          params = [...key,data.completed]
          break
        case 'fence':
          sql = 'SELECT futscout_catalog.fence_stopped_publisher($1,$2,$3,$4) AS result'
          params = [scope,data.owner,actor,data.evidence]
          break
        case 'reconcile':
          sql = 'SELECT futscout_catalog.reconcile_promotion($1,$2,$3,$4,$5) AS result'
          params = [scope,data.owner,actor,data.live,data.evidence]
          break
        default: throw Error('CATALOGUE_COMMAND_DISABLED')
      }
      const query = await db.query(sql,params)
      const result = query.rows[0].result
      await db.query('UPDATE futscout_catalog.gateway_request SET reply=$2 WHERE nonce=$1',[nonce,JSON.stringify({result})])
      await db.query('COMMIT')
      return result
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {})
      throw error
    } finally { db.release() }
  }
}
