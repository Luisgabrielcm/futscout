import data from './officialGameVisuals.json'
import type { Player } from '../types/player'
import { resolveAssetSource, normalizeAssetReference, type AssetReference } from './assetPipeline'
type Portrait={eaId:string;birthDate:string;src:string;sourceUrl:string;license:string;licenseUrl:string;attribution:string;author:string;sha256:string}
type Brand={eaId:string;entityId:string;name:string;src:string;sourceUrl:string;sha256:string}
type Flag={eaId:string;src:string;aliases:string[]}
const registry=data as unknown as {validatedAt:string;portraits:Record<string,Portrait>;clubs:Record<string,Brand>;flags:Flag[];nationalTeams:Record<string,{eaId:string;src:string}>}
const clubsByEntity=new Map(Object.values(registry.clubs).map(r=>[r.entityId,r]))
export function officialGamePortrait(eaId?:string,birthDate?:string|null){const r=eaId?registry.portraits[eaId]:undefined;return r&&r.birthDate===birthDate?r:null}
export { officialGameFlag, officialGameNationalCrest } from "./officialGameFlags"
export function applyOfficialGameVisuals(player:Player,context:'GAME'|'REAL'){
 if(context!=='GAME')return player
 const portrait=officialGamePortrait(player.nativeGameProfile?.eaId,player.dateOfBirth)
 if(!player.image?.trim()&&portrait)player.image=portrait.src
 const club=player.club,r=club?.eaId?registry.clubs[club.eaId]:(club?.id?clubsByEntity.get(club.id):undefined)
 if(club&&r&&club.id===r.entityId&&!resolveAssetSource(club.asset??club.imageUrl,'club')){
  const asset:AssetReference={identity:{entityType:'club',provider:'ea-ratings',providerEntityId:r.eaId,assetType:'CREST'},entityId:r.entityId,sourceUrl:r.sourceUrl,storageUrl:r.src,contentHash:r.sha256,version:1,fetchedAt:registry.validatedAt,rightsStatus:'APPROVED',displayPolicy:'DISPLAY_ALLOWED',status:'ACTIVE'}
  const approved=normalizeAssetReference(asset);if(approved)club.asset=approved
 }
 return player
}
