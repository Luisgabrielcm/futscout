import 'server-only'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {CLUB_HISTORY_ARCHIVE_DIGEST,historicalHonoursReader,type ClubHistoricalHonoursArchive} from '../lib/clubHistoricalHonours'
import {gamePublicClubIds} from '../lib/gamePublicClubDirectory'
import {selectedEaCatalog} from '../lib/selectedEaCatalog.server'
import {realTeamProviderId,type RealTeamClub} from '../lib/clubRealTeamIdentity'

// Exact private artifact, admitted with the release. No source captures or
// identity envelopes are shipped in public/, client props or API responses.
export {CLUB_HISTORY_ARCHIVE_DIGEST} from '../lib/clubHistoricalHonours'
let loaded:{read:ReturnType<typeof historicalHonoursReader>;credits:{authors:string;url:string}[]}|undefined
function archive(){
  if(loaded)return loaded
  let raw:string
  try{raw=readFileSync(join(process.cwd(),'private/club-history-honours/reviewed-v1.json'),'utf8')}
  catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error
    // Public CI remains independent of private snapshots. A Production
    // candidate cannot serve this release with the required artifact absent.
    if(process.env.VERCEL_ENV==='production')throw Error('CLUB_HISTORY_PRIVATE_ARCHIVE_REQUIRED')
    return null
  }
  const value=JSON.parse(raw) as ClubHistoricalHonoursArchive
  if(value.digest!==CLUB_HISTORY_ARCHIVE_DIGEST)throw Error('CLUB_HISTORY_PRIVATE_ARCHIVE_CHANGED')
  const read=historicalHonoursReader(value,gamePublicClubIds(selectedEaCatalog()))
  loaded={read,credits:value.sources.map(({authors,url})=>({authors,url}))}
  return loaded
}

export function readHistoricalClubHonours(club:RealTeamClub){
  const source=archive()
  if(!source||!club.externalId)return []
  let providerTeamId:number|null
  try{providerTeamId=realTeamProviderId(club)}catch(error){
    if(error instanceof Error&&['REAL_TEAM_ADMISSION_AMBIGUOUS','REAL_TEAM_CATALOGUE_IDENTITY_CHANGED'].includes(error.message))return []
    throw error
  }
  return source.read(club.externalId,providerTeamId)
}

/** Only the licence-required public acknowledgement, never capture hashes or
 * the full archive. Portrait, crest and kit rights remain independent. */
export function clubHistoricalHonoursCredits(){return archive()?.credits??[]}
