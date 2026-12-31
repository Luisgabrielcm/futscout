import {clubCampaignMilestones} from './clubCampaignMilestones'

export type ClubHistoryCoverageClub = {
  id:string; externalId:string; name:string; slug:string; apiFootballId:number|null
}
export type ClubHistoryCoverageRecord = {
  clubId:string; achievementKey:string; result:'CHAMPION'|'RUNNER_UP'
}
export type ClubHistoryCoverageRow = {
  eaClubId:string
  clubId:string|null
  name:string|null
  slug:string|null
  hasRealIdentity:boolean
  verifiedTitleRecords:number
  verifiedRunnerUpRecords:number
  reviewedCampaigns:number
}

/** An absent record means the archive has no proof, never that the club has no titles. */
export function clubHistoryCoverage(
  publicEaIds:readonly string[],
  clubs:readonly ClubHistoryCoverageClub[],
  records:readonly ClubHistoryCoverageRecord[],
):{total:number;missingCatalog:number;missingRealIdentity:number;withoutTitleProof:number;withoutReviewedCampaigns:number;rows:ClubHistoryCoverageRow[]} {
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
    return {eaClubId,clubId:club?.id??null,name:club?.name??null,slug:club?.slug??null,
      hasRealIdentity:!!club?.apiFootballId,
      verifiedTitleRecords:club?achievements.get(club.id)?.size??0:0,
      verifiedRunnerUpRecords:club?runners.get(club.id)?.size??0:0,
      reviewedCampaigns:clubCampaignMilestones(eaClubId).length}
  })
  return {total:rows.length,missingCatalog:rows.filter(row=>!row.clubId).length,
    missingRealIdentity:rows.filter(row=>!row.hasRealIdentity).length,
    withoutTitleProof:rows.filter(row=>row.verifiedTitleRecords===0).length,
    withoutReviewedCampaigns:rows.filter(row=>row.reviewedCampaigns===0).length,rows}
}
