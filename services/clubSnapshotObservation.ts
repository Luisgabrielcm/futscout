import { createHash } from 'node:crypto'
import type { PoolClient } from 'pg'
import type { GatewayCall } from './catalogueGateway'

export async function observeClubSnapshot(db: PoolClient, {scope,data}: GatewayCall) {
  const {release,owner,writerNonce,bodyHash,mode,leagueId}=data
  const {rows:[row]}=await db.query(
    `SELECT a.active,a.data_only,a.candidate,p.state AS attempt,p.mode,j.state AS journal,
            r.reply->'result' AS receipt
       FROM (SELECT 1) seed
       LEFT JOIN futscout_catalog.promotion_admission a ON a.scope=$1 AND a.release_hash=$2
       LEFT JOIN futscout_catalog.promotion_attempt p
         ON p.scope=a.scope AND p.release_hash=a.release_hash AND p.owner_id=$3
       LEFT JOIN futscout_catalog."CatalogueRemoteReleaseJournal" j ON j."releaseHash"=a.release_hash
         AND j.step=CASE WHEN $6='publish' THEN 'db-publish' ELSE 'db-rollback-'||$8 END
       LEFT JOIN futscout_catalog.gateway_request r ON r.nonce=$4 AND r.body_hash=$5 AND r.actor=$7
         AND r.operation=CASE WHEN $6='publish' THEN 'clubSnapshotPublish' ELSE 'clubSnapshotRollback' END`,
    [scope,release,owner,writerNonce,bodyHash,mode,'catalogue-execution-v1',leagueId])
  if (row.candidate && (!row.data_only || row.candidate !== process.env.VERCEL_DEPLOYMENT_ID))
    throw Error('CLUB_SNAPSHOT_OBSERVATION_DEPLOYMENT_MISMATCH')
  if (row.mode && row.mode !== mode) throw Error('CLUB_SNAPSHOT_OBSERVATION_MODE_MISMATCH')
  const {rows: heads}=await db.query(
    `SELECT "publicationId",revision FROM "ClubCompetitionCurrent" WHERE "leagueId"=$1`,[data.localLeague])
  const {rows: dependents}=await db.query(
    `SELECT c."clubId",c.season,c."publicationId",c.revision
       FROM "ClubRealSeasonCurrent" c
       JOIN "ClubRealSeasonPublication" p ON p.id=c."publicationId"
       WHERE p.manifest->>'primaryPublicationId'=$1 ORDER BY c."clubId",c.season`,[data.expected])
  const observedHash=createHash('sha256').update(JSON.stringify(dependents.map(
    r=>[r.clubId,r.season,r.publicationId,r.revision]))).digest('hex')
  return {admission:row.active?'ACTIVE':row.candidate?'INACTIVE':'ABSENT',
    attempt:row.attempt??'ABSENT',journal:row.journal??'ABSENT',receipt:row.receipt,
    pointersMatch:(heads[0]?.publicationId??'ABSENT')===data.expected && String(heads[0]?.revision)===data.revision &&
      observedHash===data.dependentHash}
}
