import type {Player} from '../../types/player'

/** Domain tests supply their mapped featured players through the published Home reader contract.
 * Ranking queries and club discovery are tested separately against their real reader. */
export function homeDiscoveryFixture(featured:Player[]=[]){
  return {featured,rankings:{overall:[],potential:[],market:[]},clubs:[],leagues:[],challenges:[]}
}
