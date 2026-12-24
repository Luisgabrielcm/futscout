import type {PoolClient} from 'pg'
import {competitionHash} from '../lib/clubCompetitionIntegrity'
import {catalogueDigest} from '../lib/indexedCatalogueRead'
import {officialTrophyBindings} from '../lib/clubTrophyOfficial'
import {validateTrophyBundle,projectClubTrophies,type TrophyBundle,type TrophyMember} from '../lib/clubTrophyPublication'

type Db=Pick<PoolClient,'query'>
export const trophyPublicationId=(bundle:TrophyBundle)=>'ctp-'+bundle.plan.contentHash

/** Check Real identities independently from the stored Game league and all Player fields. */
export async function validateTrophyMembers(db:Db,bundle:TrophyBundle,publicIds:readonly string[]){
  const members=bundle.plan.members,allowed=new Set(publicIds)
  if(members.some(m=>!allowed.has(m.id)))throw Error('TROPHY_MEMBER_OUTSIDE_PUBLIC_SCOPE')
  const clubs=(await db.query('SELECT id,"externalId","eaImportVisibility" FROM "Club" WHERE id=ANY($1::text[]) ORDER BY id FOR SHARE',[members.map(m=>m.id)])).rows
  if(clubs.length!==members.length||members.some(m=>!clubs.some(c=>c.id===m.id&&c.externalId===m.eaClubId&&c.eaImportVisibility==='PUBLIC')))throw Error('TROPHY_CLUB_IDENTITY_CHANGED')
  const publications=(await db.query('SELECT p.id,p.manifest FROM "ClubCompetitionCurrent" c JOIN "ClubCompetitionPublication" p ON p.id=c."publicationId" WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(p.manifest->\'clubs\') m WHERE m->>\'id\'=ANY($1::text[])) FOR SHARE OF c,p',[members.map(m=>m.id)])).rows
  for(const row of publications){const {contentHash,...base}=row.manifest;if(row.id!=='cp-'+contentHash||competitionHash(base)!==contentHash)throw Error('TROPHY_REAL_IDENTITY_PROOF_CORRUPTED')}
  const proofs=(await db.query('SELECT id,manifest FROM "ClubCompetitionPublication" WHERE id=ANY($1::text[])',[[...new Set(members.map(m=>m.identityPublicationId))]])).rows
  for(const member of members){
    const matches=publications.flatMap(p=>p.manifest.clubs.filter((m:{id:string})=>m.id===member.id))
    if(!matches.length||matches.some((m:{apiFootballId:number;eaClubId?:string})=>m.apiFootballId!==member.providerTeamId||m.eaClubId!==undefined&&m.eaClubId!==member.eaClubId))throw Error('TROPHY_REAL_IDENTITY_CHANGED')
    const proof=proofs.find(p=>p.id===member.identityPublicationId)
    if(!proof?.manifest.clubs.some((m:{id:string;apiFootballId:number})=>m.id===member.id&&m.apiFootballId===member.providerTeamId))throw Error('TROPHY_IDENTITY_REFERENCE_UNPROVED')
  }
  if(bundle.source.kind==='OFFICIAL'){
    const approved=officialTrophyBindings(bundle.source.reviewId)
    if(members.some(m=>!approved.some(a=>a.clubId===m.id&&a.eaClubId===m.eaClubId&&a.providerTeamId===m.providerTeamId)))throw Error('TROPHY_OFFICIAL_MEMBER_NOT_REVIEWED')
  }
}

async function validateTrophySource(db:Db,bundle:TrophyBundle){
  if(bundle.source.kind==='SEASON'){
    const source=bundle.source.plan
    const row=(await db.query('SELECT p.manifest,c."publicationId",m."publicationId" "primaryPublication" FROM "ClubRealSeasonPublication" p JOIN "ClubRealSeasonCurrent" c ON c."publicationId"=p.id JOIN "ClubCompetitionPublication" b ON b.id=(p.manifest->>\'primaryPublicationId\') JOIN "ClubCompetitionCurrent" m ON m."leagueId"=b."leagueId" WHERE p.id=$1 FOR SHARE OF p,c,m',['crsp-'+source.contentHash])).rows[0]
    if(!row||row.primaryPublication!==source.primaryPublicationId||competitionHash(row.manifest)!==competitionHash(source))throw Error('TROPHY_SELECTED_CUP_SOURCE_CHANGED')
    return
  }
  if(bundle.source.kind!=='COMPETITION')return
  const source=bundle.source.bundle,sourceId='cp-'+source.plan.contentHash
  const row=(await db.query('SELECT p.manifest,p."sourceEvidence",c."publicationId" FROM "ClubCompetitionPublication" p JOIN "ClubCompetitionCurrent" c ON c."leagueId"=p."leagueId" WHERE p.id=$1 FOR SHARE OF p,c',[sourceId])).rows[0]
  if(!row||row.publicationId!==sourceId||competitionHash(row.manifest)!==competitionHash(source.plan)||competitionHash(row.sourceEvidence)!==competitionHash(source.sourceEvidence))throw Error('TROPHY_SELECTED_SOURCE_CHANGED')
}

/** Caller owns the promoter's serializable transaction and exclusive journal lock. */
export async function publishClubTrophies(db:Db,bundle:TrophyBundle,expected:string|null,revision:number,publicIds:readonly string[],reactivateRecorded=false){
  validateTrophyBundle(bundle)
  if(!Number.isSafeInteger(revision)||revision<0||expected!==null&&!/^ctp-[a-f0-9]{64}$/.test(expected))throw Error('TROPHY_BASELINE_INVALID')
  await validateTrophySource(db,bundle)
  await validateTrophyMembers(db,bundle,publicIds)
  const p=bundle.plan,id=trophyPublicationId(bundle)
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['club-trophies:'+p.editionKey])
  const head=(await db.query('SELECT publication_id,revision FROM futscout_honours.current WHERE edition_key=$1 FOR UPDATE',[p.editionKey])).rows[0]
  if(head?.publication_id===id){if(head.revision!==revision+1)throw Error('TROPHY_REVISION_CHANGED');return {id,editionKey:p.editionKey,revision:head.revision,status:'ALREADY_CURRENT'}}
  if((head?.publication_id??null)!==expected||(head?.revision??0)!==revision)throw Error('TROPHY_REVISION_CHANGED')
  const payload=JSON.stringify(p)
  const recorded=(await db.query('SELECT payload,payload_digest,previous_id FROM futscout_honours.publication WHERE id=$1',[id])).rows[0]
  if(recorded){
    // A new, explicitly admitted CAS operation may reselect a rolled-back immutable publication.
    // Reconciliation of a lost response never reaches here and never creates another revision.
    if(!reactivateRecorded||recorded.payload!==payload||recorded.payload_digest!==catalogueDigest(payload)||recorded.previous_id!==expected)throw Error('TROPHY_ALREADY_RECORDED_RECONCILE')
    await db.query('UPDATE futscout_honours.current SET publication_id=$2,revision=revision+1 WHERE edition_key=$1',[p.editionKey,id])
    return {id,editionKey:p.editionKey,revision:revision+1,status:'RESELECTED'}
  }
  await db.query('INSERT INTO futscout_honours.publication(id,edition_key,payload,payload_digest,source_evidence,previous_id) VALUES($1,$2,$3,$4,$5,$6)',[id,p.editionKey,payload,catalogueDigest(payload),JSON.stringify(bundle.source),expected])
  for(const record of p.records){const raw=JSON.stringify(record);await db.query('INSERT INTO futscout_honours.record(publication_id,achievement_key,record_id,provider_team_id,result,payload,payload_digest) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,record.achievementKey,record.id,record.teamId,record.result,raw,catalogueDigest(raw)])}
  for(const club of p.members){const raw=JSON.stringify(projectClubTrophies(p,club));await db.query('INSERT INTO futscout_honours.club_projection(publication_id,club_id,payload,payload_digest) VALUES($1,$2,$3,$4)',[id,club.id,raw,catalogueDigest(raw)])}
  await db.query('INSERT INTO futscout_honours.current(edition_key,publication_id,revision) VALUES($1,$2,$3) ON CONFLICT(edition_key) DO UPDATE SET publication_id=EXCLUDED.publication_id,revision=EXCLUDED.revision',[p.editionKey,id,revision+1])
  return {id,editionKey:p.editionKey,revision:revision+1,status:'PUBLISHED',records:p.records.length,champions:p.records.filter(r=>r.result==='CHAMPION').length,clubs:p.members.length}
}

export async function rollbackClubTrophies(db:Db,editionKey:string,expected:string,revision:number){
  if(!/^cte-[a-f0-9]{64}$/.test(editionKey)||!/^ctp-[a-f0-9]{64}$/.test(expected)||!Number.isSafeInteger(revision)||revision<1)throw Error('TROPHY_BASELINE_INVALID')
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['club-trophies:'+editionKey])
  const head=(await db.query('SELECT publication_id,revision FROM futscout_honours.current WHERE edition_key=$1 FOR UPDATE',[editionKey])).rows[0]
  if(head?.publication_id!==expected||head.revision!==revision)throw Error('TROPHY_REVISION_CHANGED')
  const source=(await db.query('SELECT previous_id FROM futscout_honours.publication WHERE id=$1 AND edition_key=$2',[expected,editionKey])).rows[0]
  if(!source)throw Error('TROPHY_ROLLBACK_RECEIPT_MISSING')
  await db.query('UPDATE futscout_honours.current SET publication_id=$2,revision=revision+1 WHERE edition_key=$1',[editionKey,source.previous_id])
  return {id:source.previous_id,editionKey,revision:revision+1,status:'ROLLED_BACK'}
}

export async function currentTrophyMembers(db:Db,publicIds:readonly string[],providerTeamIds?:readonly number[]):Promise<TrophyMember[]>{
  const rows=(await db.query('SELECT p.id,m binding,c.id club_id,c."externalId" FROM "ClubCompetitionCurrent" s JOIN "ClubCompetitionPublication" p ON p.id=s."publicationId" CROSS JOIN LATERAL jsonb_array_elements(p.manifest->\'clubs\') m JOIN "Club" c ON c.id=m->>\'id\' WHERE c.id=ANY($1::text[]) AND c."eaImportVisibility"=\'PUBLIC\' AND ($2::int[] IS NULL OR (m->>\'apiFootballId\')::int=ANY($2::int[])) ORDER BY c.id,p.id',[publicIds,providerTeamIds??null])).rows
  const members=new Map<string,TrophyMember>()
  for(const row of rows){const binding=row.binding,prior=members.get(row.club_id)
    if(prior&&prior.providerTeamId!==binding.apiFootballId)throw Error('TROPHY_AMBIGUOUS_CURRENT_REAL_IDENTITY')
    members.set(row.club_id,{id:row.club_id,eaClubId:row.externalId,providerTeamId:binding.apiFootballId,identityPublicationId:row.id})}
  return [...members.values()]
}
