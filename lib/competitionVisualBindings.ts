import {publishedGameBrand} from './sharedCatalogueVisuals'
import {realCompetitionIdentity} from './clubRealCompetitionIdentity'

/** Reviewed competition identity only, never a mapping of teams or eligibility.
 * API identities are edition-scoped by the existing verified competition catalogue.
 * Artwork remains restricted to the Game presentation and its existing rights gate.
 */
const nativeGameBindings=new Map<number,string>([[2,'ea-tournament-223'],[3,'ea-tournament-224'],[848,'ea-tournament-226']])
export function competitionGameBrand(providerLeagueId:number,season:number,context:'GAME'|'REAL',hasRegistryIdentity=false){
  // A registered but unavailable, blocked or revoked logo is not a missing binding.
  if(hasRegistryIdentity||context!=='GAME'||!realCompetitionIdentity(providerLeagueId,season))return null
  const entityId=nativeGameBindings.get(providerLeagueId)
  return entityId?publishedGameBrand('league',entityId):null
}
