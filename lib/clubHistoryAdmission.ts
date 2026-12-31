import {competitionHash} from './clubCompetitionIntegrity'
import {deduplicateTrophies,trophyRecord,type TrophyRecord} from './clubTrophies'
import type {RealTeamClub} from './clubRealTeamIdentity'
import {clubRealApplicability} from './clubRealAvailability'
import {createHash} from 'node:crypto'
export const CLUB_HISTORY_SUPPLEMENT_DIGEST='7f151095a83f66153dcf6f462cc6d48b235ebf563ec47e6e1518d864a40334d9'

export type HistorySourceUse='IDENTITY'|'TITLE'|'COACH'|'DIAGRAM'
export type HistorySourcePolicy={url:string;kind:'RSSSF'|'CLUB'|'FEDERATION'|'PUBLIC_AUTHORITY'|'NEWS'|'ENCYCLOPEDIA'|'COMMONS';
  uses:HistorySourceUse[];reuse:'ACKNOWLEDGED_FACTS'|'CC_BY_SA_FACTS'|'LICENSED_DIAGRAM_COMPONENT';credit:string;licenceUrl?:string}
export type AdmittedHistorySource={url:string;sha256:string;fetchedAt:string;policy:number}
export type AdmittedHistoryTitle={competitionKey:string;competitionName:string;country:string;category:'DOMESTIC'|'CONTINENTAL';
  titleKind:'LEAGUE'|'CUP'|'LEAGUE_PLAYOFF';edition:string;season:number;phase:string;scope:'OVERALL'|'GROUP'|'REGIONAL';groupName?:string;
  source:number;factHash:string;result:'CHAMPION'}
export type CoachStatus='REPORTED_CURRENT'|'ANNOUNCED_2027'|'ANNOUNCED_DEPARTURE'|'VACANT'|'SUCCESSOR_UNPROVED'|'HISTORICAL'|'DATED_APPOINTMENT'
export type AdmittedCoach={name:string|null;status:CoachStatus;source:number;sourceDate:string|null;asOf:string;context?:string}
export type PublicCoach=Pick<AdmittedCoach,'name'|'status'|'sourceDate'|'asOf'>
export type DiagramAttribution={file:string;author:string;licence:'CC0'|'CC BY 4.0'|'CC BY-SA 4.0';licenceUrl:string;url:string;metadataHash:string;metadataUrl:string}
export type PublicDiagramPart={x:number;y:number;width:number;height:number;color:string;dataUri:string}
export type AdmittedDiagram={edition:string;country:string;source:number;licence:'CC0'|'CC BY 4.0'|'CC BY-SA 4.0';
  parts:(PublicDiagramPart&{blobHash:string;attribution:number})[];attributions:DiagramAttribution[]}
export type PublicDiagram={edition:string;licence:AdmittedDiagram['licence'];parts:PublicDiagramPart[]}
export type PublicHistorySupplement={coach?:PublicCoach;name:string;founded?:number;stadium?:string;diagram?:PublicDiagram}
export type AdmittedHistoryClub={eaClubId:string;name:string;country:string;providerTeamId:number|null;
  catalogue:{id:string;slug:string;apiFootballId:number|null;leagueId:string};identitySources:number[];titles:AdmittedHistoryTitle[];
  founded?:number;stadium?:string;coach?:AdmittedCoach;diagram?:AdmittedDiagram}
export type ClubHistorySupplement={version:1;kind:'ADMITTED_CLUB_HISTORY_SUPPLEMENT';publicEaIds:string[];
  policies:HistorySourcePolicy[];sources:AdmittedHistorySource[];clubs:AdmittedHistoryClub[];digest:string}

const isHash=(s:string)=>/^[a-f0-9]{64}$/.test(s)
const date=(s:string)=>Number.isFinite(Date.parse(s))
const coachStates:CoachStatus[]=['REPORTED_CURRENT','ANNOUNCED_2027','ANNOUNCED_DEPARTURE','VACANT','SUCCESSOR_UNPROVED','HISTORICAL','DATED_APPOINTMENT']

/** Exact source policies travel inside the release-pinned private artifact. A
 * host match alone never admits a URL, a source, or a use. V1 RSSSF admission is
 * deliberately unchanged. No capture, methodology or identity envelope is public. */
export function validateClubHistorySupplement(a:ClubHistorySupplement,publicIds:readonly string[],expectedDigest:string){
  const {digest,...body}=a
  if(a.version!==1||a.kind!=='ADMITTED_CLUB_HISTORY_SUPPLEMENT'||!isHash(expectedDigest)||digest!==expectedDigest||competitionHash(body)!==digest)throw Error('HISTORY_SUPPLEMENT_DIGEST_CHANGED')
  if(new Set(a.publicEaIds).size!==a.publicEaIds.length||competitionHash([...a.publicEaIds].sort())!==competitionHash([...publicIds].sort()))throw Error('HISTORY_SUPPLEMENT_PUBLIC_SCOPE_CHANGED')
  const urls=new Set<string>()
  for(const p of a.policies){
    const u=new URL(p.url)
    if(u.protocol!=='https:'||u.username||u.password||u.hash||[...u.searchParams.keys()].some(k=>/token|password|secret|api.?key/i.test(k))||
      !p.credit.trim()||!p.uses.length||p.uses.some(use=>!['IDENTITY','TITLE','COACH','DIAGRAM'].includes(use))||urls.has(p.url))throw Error('HISTORY_SOURCE_POLICY_INVALID')
    if(p.kind==='ENCYCLOPEDIA'&&(!/^(?:en|fr|de|pl)\.wikipedia\.org$/.test(u.hostname)||!u.pathname.startsWith('/wiki/')||p.reuse!=='CC_BY_SA_FACTS'||p.licenceUrl!=='https://creativecommons.org/licenses/by-sa/4.0/'))throw Error('HISTORY_ENCYCLOPEDIA_POLICY_INVALID')
    if(p.kind==='RSSSF'&&(!['rsssf.org','www.rsssf.org'].includes(u.hostname)||p.reuse!=='ACKNOWLEDGED_FACTS'))throw Error('HISTORY_RSSSF_POLICY_INVALID')
    if(!['RSSSF','CLUB','FEDERATION','PUBLIC_AUTHORITY','NEWS','ENCYCLOPEDIA','COMMONS'].includes(p.kind)||!['ACKNOWLEDGED_FACTS','CC_BY_SA_FACTS','LICENSED_DIAGRAM_COMPONENT'].includes(p.reuse))throw Error('HISTORY_SOURCE_POLICY_INVALID')
    if(p.kind==='COMMONS'&&(!p.uses.every(use=>use==='DIAGRAM')||p.reuse!=='LICENSED_DIAGRAM_COMPONENT'))throw Error('HISTORY_DIAGRAM_POLICY_INVALID')
    if(p.kind!=='COMMONS'&&p.uses.includes('DIAGRAM'))throw Error('HISTORY_PHOTOGRAPH_NOT_AUTHORISED')
    urls.add(p.url)
  }
  const source=(index:number,use:HistorySourceUse)=>{
    const s=a.sources[index],p=s&&a.policies[s.policy]
    if(!Number.isSafeInteger(index)||!s||!isHash(s.sha256)||!date(s.fetchedAt)||!p||p.url!==s.url||!p.uses.includes(use))throw Error('HISTORY_SOURCE_USE_NOT_ADMITTED')
    return s
  }
  for(let i=0;i<a.sources.length;i++){const s=a.sources[i],p=a.policies[s.policy];if(!Number.isSafeInteger(s.policy)||!p||p.url!==s.url||!isHash(s.sha256)||!date(s.fetchedAt))throw Error('HISTORY_SOURCE_NOT_ADMITTED')}
  const ids=new Set<string>(),achievements=new Set<string>(),winners=new Map<string,string>()
  for(const c of a.clubs){
    if(ids.has(c.eaClubId)||!a.publicEaIds.includes(c.eaClubId)||clubRealApplicability({...c.catalogue,externalId:c.eaClubId})==='GAME_ONLY_NO_REAL_COMPETITION'||!c.name.trim()||!c.country.trim()||
      !c.catalogue.id||!c.catalogue.slug||!c.catalogue.leagueId||!c.identitySources.length||
      !(c.providerTeamId===null||Number.isSafeInteger(c.providerTeamId)&&c.providerTeamId>0))throw Error('HISTORY_CLUB_IDENTITY_INVALID')
    ids.add(c.eaClubId);c.identitySources.forEach(i=>source(i,'IDENTITY'))
    if(c.founded!==undefined&&(!Number.isSafeInteger(c.founded)||c.founded<1800||c.founded>new Date().getUTCFullYear()))throw Error('HISTORY_FOUNDATION_UNPROVED')
    for(const t of c.titles){
      const s=source(t.source,'TITLE'),m=/^(\d{4})(?:\/(\d{2}|\d{4}))?$/.exec(t.edition),start=m?Number(m[1]):NaN
      let end=m?.[2]?Number(m[2]):start;if(m?.[2]?.length===2){end+=Math.floor(start/100)*100;if(end<start)end+=100}
      if(t.result!=='CHAMPION'||!m||!(t.season===start||!m[2]&&t.season===start-1)||end<start||end-start>1||end>new Date(s.fetchedAt).getUTCFullYear()||
        !/^[A-Z][A-Z0-9_]*$/.test(t.phase)||!t.competitionKey||!t.competitionName||!t.country||!isHash(t.factHash)||
        !['DOMESTIC','CONTINENTAL'].includes(t.category)||!['LEAGUE','CUP','LEAGUE_PLAYOFF'].includes(t.titleKind)||
        !['OVERALL','GROUP','REGIONAL'].includes(t.scope)||t.scope==='GROUP'&&(!t.groupName?.trim()||!t.phase.startsWith('GROUP_'))||
        t.scope!=='GROUP'&&t.phase.startsWith('GROUP_'))throw Error('HISTORY_TITLE_EDITION_UNPROVED')
      if(t.category==='DOMESTIC'&&t.country!==c.country)throw Error('HISTORY_TITLE_COUNTRY_CONFLICT')
      const editionKey=[t.competitionKey,end,t.phase,t.titleKind].join(':'),key=c.eaClubId+':'+editionKey
      if(achievements.has(key))throw Error('HISTORY_TITLE_DUPLICATE')
      if(winners.has(editionKey)&&winners.get(editionKey)!==c.eaClubId)throw Error('HISTORY_TITLE_WINNER_CONFLICT')
      achievements.add(key);winners.set(editionKey,c.eaClubId)
    }
    if(c.coach){const v=c.coach;source(v.source,'COACH');if(!coachStates.includes(v.status)||!date(v.asOf)||v.sourceDate!==null&&!date(v.sourceDate)||
      !['VACANT','HISTORICAL','SUCCESSOR_UNPROVED'].includes(v.status)&&!v.name?.trim())throw Error('HISTORY_COACH_STATUS_UNPROVED')}
    if(c.diagram){const k=c.diagram,s=source(k.source,'DIAGRAM'),m=/^(\d{4})(?:–\d{2})?$/.exec(k.edition)
      if(!m||Number(m[1])>new Date(s.fetchedAt).getUTCFullYear()||k.country!==c.country||k.parts.length!==5||k.attributions.length!==5)throw Error('HISTORY_DIAGRAM_EDITION_UNPROVED')
      const geometry=[[0,0,31,59],[31,0,38,59],[69,0,31,59],[0,59,100,36],[0,95,100,40]]
      for(let i=0;i<5;i++){const p=k.parts[i],a=k.attributions[p.attribution],bytes=Buffer.from(p.dataUri.slice('data:image/png;base64,'.length),'base64')
        if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(p.dataUri)||bytes.length<45||bytes.length>1000000||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.subarray(12,16).toString()!=='IHDR'||bytes.subarray(-8,-4).toString()!=='IEND'||
          createHash('sha256').update(bytes).digest('hex')!==p.blobHash||bytes.readUInt32BE(16)!==p.width||bytes.readUInt32BE(20)!==p.height||
          JSON.stringify([p.x,p.y,p.width,p.height])!==JSON.stringify(geometry[i])||!/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(p.color)||
          !a||!a.author.trim()||!a.file.startsWith('File:Kit_')||!isHash(a.metadataHash)||!['CC0','CC BY 4.0','CC BY-SA 4.0'].includes(a.licence))throw Error('HISTORY_DIAGRAM_COMPONENT_UNPROVED')
        const u=new URL(a.url),l=new URL(a.licenceUrl),meta=new URL(a.metadataUrl)
        if(u.protocol!=='https:'||u.hostname!=='commons.wikimedia.org'||!u.pathname.startsWith('/wiki/File:Kit_')||u.search||u.hash||
          l.protocol!=='https:'||l.hostname!=='creativecommons.org'||meta.protocol!=='https:'||meta.hostname!=='commons.wikimedia.org'||meta.pathname!=='/w/api.php')throw Error('HISTORY_DIAGRAM_RIGHTS_UNPROVED')
      }
      const expected=k.attributions.some(a=>a.licence==='CC BY-SA 4.0')?'CC BY-SA 4.0':k.attributions.some(a=>a.licence==='CC BY 4.0')?'CC BY 4.0':'CC0'
      if(k.licence!==expected)throw Error('HISTORY_DIAGRAM_SHAREALIKE_REQUIRED')
    }
  }
  return a
}

export function clubHistorySupplementReader(a:ClubHistorySupplement,publicIds:readonly string[],digest:string){
  validateClubHistorySupplement(a,publicIds,digest)
  const clubs=new Map(a.clubs.map(c=>[c.eaClubId,c]))
  return (club:RealTeamClub,providerTeamId:number|null)=>{
    const c=clubs.get(club.externalId??'')
    if(!c||club.id!==c.catalogue.id||club.slug!==c.catalogue.slug||club.apiFootballId!==c.catalogue.apiFootballId||club.leagueId!==c.catalogue.leagueId||
      providerTeamId!==null&&providerTeamId!==c.providerTeamId)return null
    const titles=deduplicateTrophies(c.titles.map(t=>{
      const s=a.sources[t.source]
      return trophyRecord({teamId:c.providerTeamId,eaClubId:c.eaClubId,teamName:c.name,competitionKey:t.competitionKey,competitionName:t.competitionName,
        category:t.category,titleKind:t.titleKind,season:t.season,edition:t.edition,phase:t.phase,titleScope:t.scope,...(t.groupName?{groupName:t.groupName}:{}),result:'CHAMPION',
        collectedAt:s.fetchedAt,evidence:[{provider:'REVIEWED_CLUB_HISTORY_SUPPLEMENT',source:s.url,hash:s.sha256,fetchedAt:s.fetchedAt}],decision:{rule:'REVIEWED_CANONICAL_COMPETITION_EDITION',fixtures:[],tableHash:t.factHash}})
    }))
    const facts:PublicHistorySupplement={name:c.name,...(c.founded?{founded:c.founded}:{}),...(c.stadium?{stadium:c.stadium}:{}),
      ...(c.diagram?{diagram:{edition:c.diagram.edition,licence:c.diagram.licence,parts:c.diagram.parts.map(({x,y,width,height,color,dataUri})=>({x,y,width,height,color,dataUri}))}}:{}),
      ...(c.coach?{coach:{name:c.coach.name,status:c.coach.status,sourceDate:c.coach.sourceDate,asOf:c.coach.asOf}}:{})}
    return {titles,facts}
  }
}

export {historicalTitleDisplay} from './i18n/clubHistory'
