import 'server-only'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {CLUB_HISTORY_SUPPLEMENT_DIGEST,clubHistorySupplementReader,type ClubHistorySupplement} from '../lib/clubHistoryAdmission'
import {gamePublicClubIds} from '../lib/gamePublicClubDirectory'
import {selectedEaCatalog} from '../lib/selectedEaCatalog.server'
import {realTeamProviderId,type RealTeamClub} from '../lib/clubRealTeamIdentity'
import {clubRealApplicability} from '../lib/clubRealAvailability'

export {CLUB_HISTORY_SUPPLEMENT_DIGEST} from '../lib/clubHistoryAdmission'
let loaded:{read:ReturnType<typeof clubHistorySupplementReader>;credits:{authors:string;url:string;licenceUrl?:string}[];diagramCredits:{club:string;edition:string;licence:string;parts:{file:string;author:string;url:string;licence:string;licenceUrl:string}[]}[]}|undefined
function archive(){
  if(loaded)return loaded
  let raw:string
  try{raw=readFileSync(join(process.cwd(),'private/club-history-honours/supplement-v1.json'),'utf8')}
  catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;if(process.env.VERCEL_ENV==='production')throw Error('CLUB_HISTORY_SUPPLEMENT_REQUIRED');return null}
  const a=JSON.parse(raw) as ClubHistorySupplement
  const read=clubHistorySupplementReader(a,gamePublicClubIds(selectedEaCatalog()),CLUB_HISTORY_SUPPLEMENT_DIGEST)
  loaded={read,credits:a.policies.filter(p=>p.kind!=='COMMONS').map(p=>({authors:p.credit,url:p.url,...(p.licenceUrl?{licenceUrl:p.licenceUrl}:{})})),
    diagramCredits:a.clubs.flatMap(c=>c.diagram?[{club:c.name,edition:c.diagram.edition,licence:c.diagram.licence,parts:c.diagram.attributions.map(({file,author,url,licence,licenceUrl})=>({file,author,url,licence,licenceUrl}))}]:[])}
  return loaded
}
export function readClubHistorySupplement(club:RealTeamClub){
  if(clubRealApplicability({...club,externalId:club.externalId??null})==='GAME_ONLY_NO_REAL_COMPETITION')return null
  let provider:number|null
  try{provider=realTeamProviderId(club)}catch(error){if(error instanceof Error&&['REAL_TEAM_ADMISSION_AMBIGUOUS','REAL_TEAM_CATALOGUE_IDENTITY_CHANGED'].includes(error.message))return null;throw error}
  return archive()?.read(club,provider)??null
}
export function clubHistorySupplementCredits(){return archive()?.credits??[]}
export function clubDiagramCredits(){return archive()?.diagramCredits??[]}
