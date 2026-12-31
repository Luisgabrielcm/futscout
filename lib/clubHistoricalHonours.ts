import {competitionHash} from './clubCompetitionIntegrity'
import {deduplicateTrophies,trophyRecord,type TrophyRecord} from './clubTrophies'

export const CLUB_HISTORY_ARCHIVE_DIGEST='fbb986f41ac19c63ad32ac85e0f618a5bb014a2c87571c31ffd245068184a70c'

export type HistoricalHonourSource={url:string;sha256:string;fetchedAt:string;authors:string;reuse:'COPY_WITH_ACKNOWLEDGEMENT'}
export type HistoricalHonour={competitionKey:string;competitionName:string;category:'DOMESTIC'|'CONTINENTAL';
  season:number;edition:string;phase:string;titleKind:TrophyRecord['titleKind'];source:number;lineHash:string}
export type HistoricalHonourClub={eaClubId:string;providerTeamId:number;name:string;honours:HistoricalHonour[]}
export type ClubHistoricalHonoursArchive={version:1;kind:'REVIEWED_CLUB_HISTORICAL_HONOURS';
  publicEaIds:string[];sources:HistoricalHonourSource[];clubs:HistoricalHonourClub[];digest:string}

const hash=(value:string)=>/^[a-f0-9]{64}$/.test(value)

/** The exact reviewed file is part of the signed release, not a caller's claim.
 * Captures and identity envelopes remain in the private research checkpoint.
 * This validator never fetches providers or writes catalogue data. */
export function validateClubHistoricalHonours(archive:ClubHistoricalHonoursArchive,publicEaIds:readonly string[]){
  const {digest,...body}=archive
  if(archive.version!==1||archive.kind!=='REVIEWED_CLUB_HISTORICAL_HONOURS'||!hash(digest)||competitionHash(body)!==digest)throw Error('HISTORICAL_HONOURS_ARCHIVE_CHANGED')
  if(new Set(archive.publicEaIds).size!==archive.publicEaIds.length||
    competitionHash([...archive.publicEaIds].sort())!==competitionHash([...publicEaIds].sort()))throw Error('HISTORICAL_HONOURS_PUBLIC_SCOPE_CHANGED')
  const sourceKeys=new Set<string>()
  for(const source of archive.sources){
    const url=new URL(source.url)
    if(url.protocol!=='https:'||url.username||url.password||url.search||!['rsssf.org','www.rsssf.org'].includes(url.hostname)||
      !hash(source.sha256)||!Number.isFinite(Date.parse(source.fetchedAt))||!source.authors.trim()||
      source.reuse!=='COPY_WITH_ACKNOWLEDGEMENT')throw Error('HISTORICAL_HONOURS_SOURCE_UNPROVED')
    if(sourceKeys.has(source.url))throw Error('HISTORICAL_HONOURS_DUPLICATE_SOURCE')
    sourceKeys.add(source.url)
  }
  const clubs=new Set<string>(),achievements=new Set<string>(),winners=new Map<string,number>()
  for(const club of archive.clubs){
    if(clubs.has(club.eaClubId)||!archive.publicEaIds.includes(club.eaClubId)||!Number.isSafeInteger(club.providerTeamId)||club.providerTeamId<1||!club.name.trim())throw Error('HISTORICAL_HONOURS_CLUB_IDENTITY_INVALID')
    clubs.add(club.eaClubId)
    for(const honour of club.honours){
      const source=archive.sources[honour.source]
      const edition=/^(\d{4})(?:\/(\d{4}|\d{2}))?(?: · [A-Z_]+)?$/.exec(honour.edition)
      const start=edition?Number(edition[1]):NaN
      const end=edition?.[2]?(edition[2].length===2?Math.floor(start/100)*100+Number(edition[2])+(Number(edition[2])<start%100?100:0):Number(edition[2])):start
      if(!Number.isSafeInteger(honour.source)||!source||!hash(honour.lineHash)||
        !Number.isSafeInteger(honour.season)||honour.season<1800||honour.season>new Date(source.fetchedAt).getUTCFullYear()||
        !edition||end<start||end-start>1||end>new Date(source.fetchedAt).getUTCFullYear()||
        !(honour.season===start||!edition[2]&&honour.season===start-1)||
        !honour.edition.trim()||!honour.competitionKey.trim()||!honour.competitionName.trim()||
        !/^[A-Z][A-Z0-9_]*$/.test(honour.phase)||!['DOMESTIC','CONTINENTAL'].includes(honour.category)||
        !['LEAGUE','CUP','LEAGUE_PLAYOFF'].includes(honour.titleKind))throw Error('HISTORICAL_HONOURS_EDITION_UNPROVED')
      const editionKey=[honour.competitionKey,honour.season,honour.phase,honour.titleKind].join(':')
      if(winners.has(editionKey)&&winners.get(editionKey)!==club.providerTeamId)throw Error('HISTORICAL_HONOURS_WINNER_CONFLICT')
      winners.set(editionKey,club.providerTeamId)
      const key=club.eaClubId+':'+editionKey
      if(achievements.has(key))throw Error('HISTORICAL_HONOURS_DUPLICATE_ACHIEVEMENT')
      achievements.add(key)
    }
  }
  return archive
}

/** The caller supplies the current authenticated Real mapping; EA aliases are
 * never matched by name and an old mapping is held instead of being reassigned. */
export function historicalHonoursReader(archive:ClubHistoricalHonoursArchive,publicEaIds:readonly string[]){
  validateClubHistoricalHonours(archive,publicEaIds)
  const clubs=new Map(archive.clubs.map(club=>[club.eaClubId,club]))
  return (eaClubId:string,providerTeamId:number|null):TrophyRecord[]=>{
    const club=clubs.get(eaClubId)
    if(!club||club.providerTeamId!==providerTeamId)return []
    return deduplicateTrophies(club.honours.map(honour=>{
      const source=archive.sources[honour.source]
      return trophyRecord({teamId:club.providerTeamId,teamName:club.name,competitionKey:honour.competitionKey,
        competitionName:honour.competitionName,category:honour.category,titleKind:honour.titleKind,
        season:honour.season,edition:honour.edition,phase:honour.phase,result:'CHAMPION',collectedAt:source.fetchedAt,
        evidence:[{provider:'REVIEWED_HISTORICAL_HONOURS',source:source.url,hash:source.sha256,fetchedAt:source.fetchedAt}],
        decision:{rule:'REVIEWED_COMPLETED_HONOURS_ROLL_V1',fixtures:[],tableHash:honour.lineHash}})
    }))
  }
}
