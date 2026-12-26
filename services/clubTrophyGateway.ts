import {createHash} from 'node:crypto'
import type {PoolClient} from 'pg'
import type {GatewayCall} from './catalogueGateway'
import {publishClubTrophies,rollbackClubTrophies,trophyPublicationId} from './clubTrophyPublication'
import {validateTrophyBundle,type TrophyPacket} from '../lib/clubTrophyPublication'

const digest=(raw:string)=>createHash('sha256').update(raw).digest('hex')
export const trophyJournalCounter=(editionKey:string)=>String(Number.parseInt(editionKey.slice(4,13),16)+1)

/** Dedicated honours capability; it cannot select a deployment or invoke the Player writer. */
export async function clubTrophyGatewayOperation(tx:PoolClient,{actor,data,op,scope}:GatewayCall){
  const rollback=op==='clubTrophyRollback',raw=String(data.packet)
  if(op!=='clubTrophyPublish'&&!rollback)throw Error('TROPHY_OPERATION_INVALID')
  if(digest(raw)!==data.release)throw Error('TROPHY_RELEASE_CHANGED')
  const packet=JSON.parse(raw) as TrophyPacket
  if(packet.version!==1||packet.kind!=='club-trophies'||digest(JSON.stringify(packet.scope))!=='9799119636e5a6dec97b3c2e74387b79e31dbbe6635c84a0d66079a5fccdc1e3')throw Error('TROPHY_PUBLIC_SCOPE_CHANGED')
  validateTrophyBundle(packet.bundle)
  const {previousPublication:previous,previousRevision:revision,bundle}=packet
  if(!Number.isSafeInteger(revision)||revision<0||previous!==null&&!/^ctp-[a-f0-9]{64}$/.test(previous))throw Error('TROPHY_BASELINE_INVALID')
  const {rows:[authorization]}=await tx.query(`SELECT a.candidate,j.state
    FROM futscout_catalog.promotion_attempt p JOIN futscout_catalog.promotion_admission a USING(scope,release_hash)
    JOIN futscout_catalog."CatalogueRemoteReleaseJournal" j ON j."releaseHash"=p.release_hash AND j.step=$6
    WHERE p.scope=$1 AND p.release_hash=$2 AND p.owner_id=$3 AND p.holder=$4 AND p.mode=$5
      AND p.state='RUNNING' AND a.active AND a.data_only AND a.baseline=a.candidate FOR UPDATE OF p,a,j`,
    [scope,data.release,data.owner,actor,rollback?'rollback':'publish',rollback?'db-rollback-'+trophyJournalCounter(bundle.plan.editionKey):'db-publish'])
  if(authorization?.state!=='INTENT'||authorization.candidate!==process.env.VERCEL_DEPLOYMENT_ID)throw Error('TROPHY_DATA_ONLY_INTENT_REQUIRED')
  const {rows:[visible]}=await tx.query('SELECT count(*)::int n FROM "Club" WHERE id=ANY($1::text[]) AND "eaImportVisibility"=\'PUBLIC\'',[packet.scope.clubIds])
  if(visible.n!==632)throw Error('TROPHY_PUBLIC_SCOPE_CHANGED')
  if(bundle.plan.members.some(m=>!packet.scope.clubIds.includes(m.id)))throw Error('TROPHY_MEMBER_OUTSIDE_PUBLIC_SCOPE')
  return rollback?rollbackClubTrophies(tx,bundle.plan.editionKey,trophyPublicationId(bundle),revision+1):publishClubTrophies(tx,bundle,previous,revision,packet.scope.clubIds,packet.reactivateRecorded===true)
}

/** Independent receipt and current pointer, in the gateway's repeatable-read read-only transaction. */
export async function observeClubTrophies(tx:PoolClient,{scope,data}:GatewayCall){
  const {rows:[row]}=await tx.query(`SELECT a.active,a.data_only,a.candidate,p.state attempt,p.mode,j.state journal,r.reply->'result' receipt
    FROM (SELECT 1) seed LEFT JOIN futscout_catalog.promotion_admission a ON a.scope=$1 AND a.release_hash=$2
    LEFT JOIN futscout_catalog.promotion_attempt p ON p.scope=a.scope AND p.release_hash=a.release_hash AND p.owner_id=$3
    LEFT JOIN futscout_catalog."CatalogueRemoteReleaseJournal" j ON j."releaseHash"=a.release_hash AND j.step=CASE WHEN $6='publish' THEN 'db-publish' ELSE 'db-rollback-'||$8 END
    LEFT JOIN futscout_catalog.gateway_request r ON r.nonce=$4 AND r.body_hash=$5 AND r.actor=$7
      AND r.operation=CASE WHEN $6='publish' THEN 'clubTrophyPublish' ELSE 'clubTrophyRollback' END`,
    [scope,data.release,data.owner,data.writerNonce,data.bodyHash,data.mode,'catalogue-execution-v1',trophyJournalCounter(String(data.edition))])
  if(row.candidate&&(!row.data_only||row.candidate!==process.env.VERCEL_DEPLOYMENT_ID))throw Error('TROPHY_OBSERVATION_DEPLOYMENT_CHANGED')
  if(row.mode&&row.mode!==data.mode)throw Error('TROPHY_OBSERVATION_MODE_CHANGED')
  const {rows:[head]}=await tx.query('SELECT publication_id,revision FROM futscout_honours.current WHERE edition_key=$1',[data.edition])
  return {admission:row.active?'ACTIVE':row.candidate?'INACTIVE':'ABSENT',attempt:row.attempt??'ABSENT',journal:row.journal??'ABSENT',receipt:row.receipt,
    pointersMatch:(head?.publication_id??'ABSENT')===data.expected&&String(head?.revision??0)===data.revision}
}
