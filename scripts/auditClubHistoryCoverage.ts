/** Read-only census of the complete EA FC club directory against the published archive.
 * Usage: npx tsx scripts/auditClubHistoryCoverage.ts --read-only --output /private/census.private.json
 * Connection comes only from FUTSCOUT_CLUB_HISTORY_READ_ONLY_URL in memory.
 * Detailed evidence is written only to the chosen private file, never stdout.
 * This script does not fetch providers or publish data.
 */
import {Pool} from 'pg'
import {gamePublicClubIds} from '../lib/gamePublicClubDirectory'
import {catalogueDigest} from '../lib/indexedCatalogueRead'
import {clubHistoryCoverage,type ClubHistoryCoverageClub,type ClubHistoryCoverageRecord} from '../lib/clubHistoryCoverage'
import {readFile,writeFile} from 'node:fs/promises'
import {join,resolve,sep} from 'node:path'
import {clubProfileFactsFromEvidence} from '../lib/clubProfileFacts'
import {verifiedClubCountry,type ClubCountrySource} from '../lib/clubCountryIdentity'
import {CLUB_HISTORY_ARCHIVE_DIGEST,historicalHonoursReader,type ClubHistoricalHonoursArchive} from '../lib/clubHistoricalHonours'
import {realTeamProviderId} from '../lib/clubRealTeamIdentity'
import {deduplicateTrophies,type TrophyRecord} from '../lib/clubTrophies'
import {CLUB_HISTORY_SUPPLEMENT_DIGEST,clubHistorySupplementReader,type ClubHistorySupplement} from '../lib/clubHistoryAdmission'

async function main(){
  const args=process.argv.slice(2)
  const includeArchive=args.length===4&&args[3]==='--with-reviewed-archive'
  if(!(args.length===3||includeArchive)||args[0]!=='--read-only'||args[1]!=='--output'||!args[2].endsWith('.private.json'))throw Error('EXPLICIT_READ_ONLY_PRIVATE_OUTPUT_REQUIRED')
  const output=resolve(args[2])
  if(output.split(sep).some(segment=>['public','.next','out'].includes(segment)))throw Error('PRIVATE_AUDIT_OUTPUT_REQUIRED')
  const connectionString=process.env.FUTSCOUT_CLUB_HISTORY_READ_ONLY_URL
  if(!connectionString)throw Error('READ_ONLY_DATABASE_URL_REQUIRED')
  const publicEaIds=gamePublicClubIds(null)
  if(!publicEaIds.length)throw Error('PUBLIC_CLUB_SCOPE_MISSING')
  const pool=new Pool({connectionString,max:1,connectionTimeoutMillis:10000})
  const db=await pool.connect()
  try{
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const mode=await db.query<{transaction_read_only:string}>('SHOW transaction_read_only')
    if(mode.rows[0]?.transaction_read_only!=='on')throw Error('DATABASE_TRANSACTION_NOT_READ_ONLY')
    const clubs=(await db.query<ClubHistoryCoverageClub>(
      'SELECT id,"externalId",name,slug,"apiFootballId","leagueId" FROM "Club" WHERE "eaImportVisibility"=$1 AND "externalId"=ANY($2::text[])',
      ['PUBLIC',publicEaIds],
    )).rows
    const projections=(await db.query<{club_id:string;payload:string;payload_digest:string}>(
      `SELECT p.club_id,p.payload,p.payload_digest FROM futscout_honours.club_projection p
       JOIN futscout_honours.current c ON c.publication_id=p.publication_id
       WHERE p.club_id=ANY($1::text[])`,[clubs.map(club=>club.id)],
    )).rows
    const records:ClubHistoryCoverageRecord[]=[]
    const allRecords=new Map<string,TrophyRecord[]>()
    for(const row of projections){
      if(catalogueDigest(row.payload)!==row.payload_digest)throw Error('TROPHY_PROJECTION_CORRUPTED')
      const payload=JSON.parse(row.payload) as {version:number;club:{id:string;providerTeamId:number};records:(Omit<ClubHistoryCoverageRecord,'clubId'>&{teamId:number})[]}
      if(payload.version!==1||payload.club?.id!==row.club_id||!Array.isArray(payload.records)||
        payload.records.some(record=>record.teamId!==payload.club.providerTeamId))throw Error('TROPHY_PROJECTION_IDENTITY_CHANGED')
      records.push(...payload.records.map(record=>({clubId:row.club_id,achievementKey:record.achievementKey,result:record.result,
        competitionKey:record.competitionKey,edition:record.edition,season:record.season,evidence:record.evidence})))
      allRecords.set(row.club_id,[...(allRecords.get(row.club_id)??[]),...payload.records as TrophyRecord[]])
    }
    let supplementalRead:ReturnType<typeof clubHistorySupplementReader>|undefined
    let supplement:ClubHistorySupplement|undefined
    if(includeArchive){
      const archive=JSON.parse(await readFile(join(process.cwd(),'private/club-history-honours/reviewed-v1.json'),'utf8')) as ClubHistoricalHonoursArchive
      if(archive.digest!==CLUB_HISTORY_ARCHIVE_DIGEST)throw Error('CLUB_HISTORY_PRIVATE_ARCHIVE_CHANGED')
      const read=historicalHonoursReader(archive,publicEaIds)
      supplement=JSON.parse(await readFile(join(process.cwd(),'private/club-history-honours/supplement-v1.json'),'utf8')) as ClubHistorySupplement
      supplementalRead=clubHistorySupplementReader(supplement,publicEaIds,CLUB_HISTORY_SUPPLEMENT_DIGEST)
      records.length=0
      for(const club of clubs){
        let providerId:number|null=null
        try{providerId=realTeamProviderId(club)}catch{ /* The per-ID coverage reports the held identity. */ }
        const merged=deduplicateTrophies([...(allRecords.get(club.id)??[]),...read(club.externalId,providerId),...(supplementalRead(club,providerId)?.titles??[])])
        records.push(...merged.map(record=>({clubId:club.id,achievementKey:record.achievementKey,result:record.result,
          competitionKey:record.competitionKey,edition:record.edition,season:record.season,evidence:record.evidence})))
      }
    }
    const report=clubHistoryCoverage(publicEaIds,clubs,records)
    const evidence=(await db.query<(ClubCountrySource&{clubId:string})>(`
      SELECT m->>'id' AS "clubId",p.id AS "publicationId",p.manifest,
        (SELECT jsonb_agg(jsonb_build_object('id',t->'team'->'id','country',t->'team'->'country','national',t->'team'->'national',
          'founded',t->'team'->'founded','stadium',t->'venue'->'name','city',t->'venue'->'city'))
         FROM jsonb_array_elements(p."sourceEvidence"->'teams'->'response') t WHERE t->'team'->>'id'=m->>'apiFootballId') AS teams
      FROM (SELECT DISTINCT "publicationId" FROM "ClubCompetitionCurrent") c
      JOIN "ClubCompetitionPublication" p ON p.id=c."publicationId"
      CROSS JOIN LATERAL jsonb_array_elements(p.manifest->'clubs') m
      WHERE m->>'id'=ANY($1::text[])`,[clubs.map(club=>club.id)])).rows
    const grouped=new Map<string,ClubCountrySource[]>()
    for(const source of evidence)grouped.set(source.clubId,[...(grouped.get(source.clubId)??[]),source])
    const byId=new Map(clubs.map(club=>[club.id,club]))
    const rows=report.rows.map(row=>{
      const club=row.clubId?byId.get(row.clubId):null,sources=row.clubId?grouped.get(row.clubId)??[]:[]
      const facts=club?clubProfileFactsFromEvidence(club,sources):{founded:null,stadium:null,stadiumMapUrl:null}
      const country=club?verifiedClubCountry(club,sources):{country:null,reason:'CATALOG_ABSENT',proofs:[]}
      let providerId:number|null=null
      if(club)try{providerId=realTeamProviderId(club)}catch{/* Exact identity changes remain held. */}
      const historical=club?supplementalRead?.(club,providerId)?.facts:null
      return {...row,...facts,founded:facts.founded??historical?.founded??null,stadium:facts.stadium??historical?.stadium??null,
        country:country.country,countryReason:country.reason,sourceProofs:country.proofs,
        admittedHistoricalIdentity:!!historical,historicalCountry:supplement?.clubs.find(c=>c.eaClubId===row.eaClubId)?.country??null,
        coachReview:historical?.coach?.status??'NOT_INCLUDED_IN_PERSISTED_TEAM_EVIDENCE',
        kitReview:historical?.diagram?'ADMITTED_EDITION_AND_LICENSED_COMPONENTS':'EDITION_AND_IMAGE_RIGHTS_REVIEW_REQUIRED'}
    })
    await writeFile(output,JSON.stringify({scope:'EA_FC_PUBLIC_CLUB_DIRECTORY',readOnly:true,reviewedPrivateArchiveIncluded:includeArchive,archiveCompleteness:'UNKNOWN',...report,rows},null,2)+'\n',{flag:'wx'})
    const {rows:privateRows,...counts}=report
    process.stdout.write(JSON.stringify({...counts,rows:privateRows.length,withFoundation:rows.filter(r=>r.founded).length,withStadium:rows.filter(r=>r.stadium).length,detailedReportWritten:true})+'\n')
  }finally{
    try{await db.query('ROLLBACK')}finally{db.release();await pool.end()}
  }
}
main().catch(error=>{
  const reason=error instanceof Error&&/^[A-Z][A-Z0-9_]+$/.test(error.message)?error.message:'CLUB_HISTORY_CENSUS_FAILED'
  console.error(reason);process.exitCode=1
})
