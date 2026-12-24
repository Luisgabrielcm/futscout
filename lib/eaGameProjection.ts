import {trackingHash,type RosterSnapshot,type TrackingValue,compareRosterSnapshots} from './eaRosterTracking'

export type EaGameProjection={schemaVersion:1;edition:string;snapshotId:string;players:{eaId:string;birthDate:string|null;available:boolean;fields:Record<string,TrackingValue>}[]}
const allowed=new Set(['club','league','position','positions','overall','attributes','playStyles','roles'])
/** Source Game state only. Economics, Real data, identity and FutScout potential are not patches. */
export function buildEaGameProjection(current:RosterSnapshot,previous:RosterSnapshot|null,approvedEaIds:readonly string[]):EaGameProjection{
 const diff=compareRosterSnapshots(previous,current)
 if(!diff.accepted||current.scope.population!=='MEN'||!['SQUADS','EA_RATINGS'].includes(current.scope.kind))throw Error('EA_GAME_COMPLETE_MALE_ROSTER_REQUIRED')
 if(previous&&current.id!==previous.id&&(!previous.updatedAt||!current.updatedAt||current.updatedAt<=previous.updatedAt))throw Error('EA_GAME_CHRONOLOGICAL_ORDER_NOT_PROVEN')
 const ids=new Set(approvedEaIds);if(ids.size!==approvedEaIds.length||ids.size>100)throw Error('EA_GAME_APPROVED_BATCH_LIMIT')
 const raw=new Map(current.players.map(p=>[p.eaId,p])),before=new Map(previous?.players.map(p=>[p.eaId,p])??[])
 const players=[]
 for(const id of ids){const p=raw.get(id),old=before.get(id),change=diff.changes.find(c=>c.eaId===id)
  if(!change||change.action==='CONFLICT'||(p??old)?.gender!=='0')throw Error('EA_GAME_MALE_IDENTITY_REQUIRED')
  if(change.action==='UNCHANGED')continue
  const fields:Record<string,TrackingValue>={}
  for(const [k,v]of Object.entries(p?.fields??{}))if(allowed.has(k)&&v!==null)fields[k]=v
  if(p?.fields.potential!==undefined&&p.fields.potential!==null)fields.eaPotential=p.fields.potential
  players.push({eaId:id,birthDate:(p??old)!.birthDate,available:!!p,fields})
 }
 return{schemaVersion:1,edition:current.scope.edition,snapshotId:current.id,players}
}
/** Explicit context projection, never Object.assign onto a shared Player. */
export function selectEaGameContext<T extends object>(base:T,projection:EaGameProjection|null,eaId:string,context:'GAME'|'REAL'){
 if(context==='REAL'||!projection)return{base,game:null}
 const state=projection.players.find(p=>p.eaId===eaId)
 return{base,game:state?{...state,source:'EA_ROSTER' as const,edition:projection.edition,snapshotId:projection.snapshotId}:null}
}
export const eaGameProjectionHash=(value:EaGameProjection)=>trackingHash(value)
