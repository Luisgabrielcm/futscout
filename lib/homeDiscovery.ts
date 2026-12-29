import type { GetPlayersParams } from './playerCatalogParams'
import type { HomeMessage } from './i18n/home'
import type { Player } from '../types/player'
/** Editorial criteria use canonical catalogue filters, including primary/secondary positions. */
export const HOME_SHORTCUTS = [
  {label:'prospects', filters:{membershipContext:'GAME',maxAge:23,minPotential:80,sort:'potential-desc'}},
  {label:'freeAgents',filters:{membershipContext:'GAME',clubState:'FREE_AGENT',sort:'overall-desc'}},
  {label:'potential',filters:{membershipContext:'GAME',sort:'potential-desc'}},
  {label:'bargains',filters:{membershipContext:'GAME',clubState:'CLUB',minOverall:70,minValue:1,maxValue:10_000_000,sort:'value-asc'}},
] as const satisfies readonly {label:HomeMessage;filters:GetPlayersParams}[]
// Editorial identities only; no names, images, ratings or eligibility are hardcoded.
export const HOME_CLUB_EA_IDS = ['243','10','21','241','9','1'] as const
export const HOME_LEAGUE_EA_IDS = ['13','53','19','31','16'] as const
export const HOME_CHALLENGE_CLUBS = [
  {eaId:'11',label:'rebuild'}, {eaId:'245',label:'develop'}, {eaId:'1943',label:'grow'}, {eaId:'34',label:'promote'},
] as const satisfies readonly {eaId:string;label:HomeMessage}[]
export type HomeRankingPlayer = Pick<Player,'id'|'slug'|'name'|'image'|'baseOverall'|'potential'|'marketValue'|'club'>
export function homeRankingPlayer(player:Player):HomeRankingPlayer {
  return {id:player.id,slug:player.slug,name:player.name,image:player.image,baseOverall:player.baseOverall,potential:player.potential,marketValue:player.marketValue,club:player.club}
}
export function challengeLabel(label:HomeMessage, leagueName:string):HomeMessage {
  return label==='promote' && !/(?:\b2\.?\s*bundesliga\b|\bbundesliga\s*2\b|\bchampionship\b|\bleague\s+(?:one|two)\b)/i.test(leagueName) ? 'compete' : label
}
