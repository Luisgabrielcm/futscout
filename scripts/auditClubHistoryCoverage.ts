/** Read-only census of the complete EA FC club directory against the published archive.
 * Usage: FUTSCOUT_CLUB_HISTORY_READ_ONLY_URL=postgres://... npx tsx scripts/auditClubHistoryCoverage.ts --read-only
 * This script only emits a JSON report on stdout. It does not fetch providers or publish data.
 */
import {Pool} from 'pg'
import {gamePublicClubIds} from '../lib/gamePublicClubDirectory'
import {catalogueDigest} from '../lib/indexedCatalogueRead'
import {clubHistoryCoverage,type ClubHistoryCoverageClub,type ClubHistoryCoverageRecord} from '../lib/clubHistoryCoverage'

async function main(){
  if(process.argv.slice(2).join(' ')!=='--read-only')throw Error('EXPLICIT_READ_ONLY_AUDIT_REQUIRED')
  const connectionString=process.env.FUTSCOUT_CLUB_HISTORY_READ_ONLY_URL
  if(!connectionString)throw Error('READ_ONLY_DATABASE_URL_REQUIRED')
  const publicEaIds=gamePublicClubIds(null)
  if(!publicEaIds.length)throw Error('PUBLIC_CLUB_SCOPE_MISSING')
  const pool=new Pool({connectionString,max:1})
  const db=await pool.connect()
  try{
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const mode=await db.query<{transaction_read_only:string}>('SHOW transaction_read_only')
    if(mode.rows[0]?.transaction_read_only!=='on')throw Error('DATABASE_TRANSACTION_NOT_READ_ONLY')
    const clubs=(await db.query<ClubHistoryCoverageClub>(
      'SELECT id,"externalId",name,slug,"apiFootballId" FROM "Club" WHERE "eaImportVisibility"=$1 AND "externalId"=ANY($2::text[])',
      ['PUBLIC',publicEaIds],
    )).rows
    const projections=(await db.query<{club_id:string;payload:string;payload_digest:string}>(
      `SELECT p.club_id,p.payload,p.payload_digest FROM futscout_honours.club_projection p
       JOIN futscout_honours.current c ON c.publication_id=p.publication_id
       WHERE p.club_id=ANY($1::text[])`,[clubs.map(club=>club.id)],
    )).rows
    const records:ClubHistoryCoverageRecord[]=[]
    for(const row of projections){
      if(catalogueDigest(row.payload)!==row.payload_digest)throw Error('TROPHY_PROJECTION_CORRUPTED')
      const payload=JSON.parse(row.payload) as {version:number;club:{id:string;providerTeamId:number};records:{achievementKey:string;result:'CHAMPION'|'RUNNER_UP';teamId:number}[]}
      if(payload.version!==1||payload.club?.id!==row.club_id||!Array.isArray(payload.records)||
        payload.records.some(record=>record.teamId!==payload.club.providerTeamId))throw Error('TROPHY_PROJECTION_IDENTITY_CHANGED')
      records.push(...payload.records.map(record=>({clubId:row.club_id,achievementKey:record.achievementKey,result:record.result})))
    }
    const report=clubHistoryCoverage(publicEaIds,clubs,records)
    process.stdout.write(JSON.stringify({scope:'EA_FC_PUBLIC_CLUB_DIRECTORY',readOnly:true,archiveCompleteness:'UNKNOWN',...report},null,2)+'\n')
  }finally{
    try{await db.query('ROLLBACK')}finally{db.release();await pool.end()}
  }
}
main().catch(error=>{console.error(String(error));process.exitCode=1})
