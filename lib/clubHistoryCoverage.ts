import {clubCampaignMilestones} from './clubCampaignMilestones'
import {realTeamProviderId} from './clubRealTeamIdentity'
import {clubRealApplicability} from './clubRealAvailability'

export type ClubHistoryCoverageClub = {
  id:string; externalId:string; name:string; slug:string; apiFootballId:number|null; leagueId?:string
}
export type ClubHistoryCoverageRecord = {
  clubId:string; achievementKey:string; result:'CHAMPION'|'RUNNER_UP'
  competitionKey?:string;edition?:string;season?:number
  evidence?:readonly {provider:string;source:string;hash:string;fetchedAt:string}[]
}
export type ClubHistoryCoverageRow = {
  eaClubId:string
  clubId:string|null
  name:string|null
  slug:string|null
  hasRealIdentity:boolean
  realProviderTeamId:number|null
  identityReason:'VERIFIED_MAPPING'|'IDENTITY_ABSENT'|'IDENTITY_CHANGED'|'CATALOG_ABSENT'
  realApplicability:'GAME_ONLY'|'REAL_IDENTITY_VERIFIED'|'REVIEW_REQUIRED'
  verifiedTitleRecords:number
  verifiedRunnerUpRecords:number
  reviewedCampaigns:number
  editions:Omit<ClubHistoryCoverageRecord,'clubId'>[]
}

/** An absent record means the archive has no proof, never that the club has no titles. */
export function clubHistoryCoverage(
  publicEaIds:readonly string[],
  clubs:readonly ClubHistoryCoverageClub[],
  records:readonly ClubHistoryCoverageRecord[],
):{total:number;missingCatalog:number;missingRealIdentity:number;gameOnlyClubs:number;withoutTitleProof:number;withoutReviewedCampaigns:number;rows:ClubHistoryCoverageRow[]} {
  if(new Set(publicEaIds).size!==publicEaIds.length)throw Error('CLUB_HISTORY_DUPLICATE_PUBLIC_ID')
  const byEa=new Map<string,ClubHistoryCoverageClub>()
  const knownClubIds=new Set<string>()
  for(const club of clubs){
    if(byEa.has(club.externalId)||knownClubIds.has(club.id))throw Error('CLUB_HISTORY_DUPLICATE_CATALOG_IDENTITY')
    byEa.set(club.externalId,club);knownClubIds.add(club.id)
  }
  const achievements=new Map<string,Set<string>>(),runners=new Map<string,Set<string>>()
  for(const record of records){
    if(!knownClubIds.has(record.clubId)||!record.achievementKey||!['CHAMPION','RUNNER_UP'].includes(record.result))throw Error('CLUB_HISTORY_INVALID_TROPHY_PROJECTION')
    const target=record.result==='CHAMPION'?achievements:runners
    const keys=target.get(record.clubId)??new Set<string>()
    keys.add(record.achievementKey);target.set(record.clubId,keys)
  }
  const rows=publicEaIds.map(eaClubId=>{
    const club=byEa.get(eaClubId)
    let realProviderTeamId:number|null=null
    let identityReason:ClubHistoryCoverageRow['identityReason']=club?'IDENTITY_ABSENT':'CATALOG_ABSENT'
    if(club){
      try{
        const id=realTeamProviderId(club)
        if(id!==null&&Number.isSafeInteger(id)&&id>0){realProviderTeamId=id;identityReason='VERIFIED_MAPPING'}
      }catch{identityReason='IDENTITY_CHANGED'}
    }
    const realApplicability:ClubHistoryCoverageRow['realApplicability']=club&&clubRealApplicability(club)==='GAME_ONLY_NO_REAL_COMPETITION'?'GAME_ONLY':realProviderTeamId!==null?'REAL_IDENTITY_VERIFIED':'REVIEW_REQUIRED'
    return {eaClubId,clubId:club?.id??null,name:club?.name??null,slug:club?.slug??null,
      hasRealIdentity:realProviderTeamId!==null,realProviderTeamId,identityReason,realApplicability,
      verifiedTitleRecords:club?achievements.get(club.id)?.size??0:0,
      verifiedRunnerUpRecords:club?runners.get(club.id)?.size??0:0,
      editions:club?[...new Map(records.filter(record=>record.clubId===club.id).map(({clubId,...record})=>{void clubId;return [record.achievementKey,record] as const})).values()]
        .sort((a,b)=>(b.season??0)-(a.season??0)||a.achievementKey.localeCompare(b.achievementKey)):[],
      reviewedCampaigns:clubCampaignMilestones(eaClubId).length}
  })
  return {total:rows.length,missingCatalog:rows.filter(row=>!row.clubId).length,
    missingRealIdentity:rows.filter(row=>!row.hasRealIdentity&&row.realApplicability!=='GAME_ONLY').length,
    gameOnlyClubs:rows.filter(row=>row.realApplicability==='GAME_ONLY').length,
    withoutTitleProof:rows.filter(row=>row.verifiedTitleRecords===0).length,
    withoutReviewedCampaigns:rows.filter(row=>row.reviewedCampaigns===0).length,rows}
}
