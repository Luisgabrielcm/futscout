import {growthPage} from '../growthAnalytics'
export const AUDIENCE_CONSENT_KEY='futscout:first-party-measurement:v1'
export const AUDIENCE_ACTION='futscout:audience-action'
export const AUDIENCE_EVENTS=['page_view','engagement','search','filter','favorite_add','favorite_remove','list_save','list_remove','squad_save','squad_remove','comparison_save','compare_open','profile_open','discovery_position','discovery_youth','discovery_league','recent_player_open','compare_add','compare_remove'] as const
export type AudienceType=typeof AUDIENCE_EVENTS[number]
export type AudienceInput={id:string;type:AudienceType;path:string;context:'GAME'|'REAL';activeMs:number;locale:'pt'|'en'}
export function audienceInput(value:unknown):AudienceInput|null{
 if(!value||typeof value!=='object')return null
 const v=value as Record<string,unknown>,page=typeof v.path==='string'?growthPage(v.path):null
 if(!page||typeof v.id!=='string'||!/^\b[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v.id)||!AUDIENCE_EVENTS.includes(v.type as AudienceType)||!['GAME','REAL'].includes(v.context as string)||!Number.isInteger(v.activeMs)||(v.activeMs as number)<0||(v.activeMs as number)>30000||v.path!==page.path)return null
 return{id:v.id,type:v.type as AudienceType,path:page.path,context:v.context as 'GAME'|'REAL',activeMs:v.type==='engagement'?v.activeMs as number:0,locale:page.locale as 'pt'|'en'}
}
export function audienceAction(type:AudienceType){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent(AUDIENCE_ACTION,{detail:type}))}
