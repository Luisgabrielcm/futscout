import type { NormalizedPlayer } from '../types/normalizedPlayer'
import type { EaCatalogBatchProvenance } from '../lib/eaCatalogSemanticSync'
import { makeRosterSnapshot, compareRosterSnapshots, trackingHash, trackingScopeKey, type RosterSnapshot } from '../lib/eaRosterTracking'
import type { TrackingDashboard } from './eaRosterTrackingStore'
import { trackNormalizedEaPlayers } from './eaRosterTrackingAdapters'
import {buildEaGameProjection,type EaGameProjection} from '../lib/eaGameProjection'

export type TrackingPublication = { id:string; scopeKey:string; parentId:string|null; snapshotId:string; summary:TrackingDashboard; eaIds:string[]; decisionReference:string; ratingBatchHash:string;gameState?:EaGameProjection;restoredPublicationId?:string }
export type TrackingPublicationTx = {
 head(scope:string):Promise<string|null>
 record(id:string):Promise<TrackingPublication|null>
 persistAcceptedRatings(players:readonly NormalizedPlayer[],source:EaCatalogBatchProvenance):Promise<void>
 assertGameIdentities(players:EaGameProjection['players']):Promise<void>
 insert(record:TrackingPublication):Promise<void>
 select(scope:string,expected:string|null,next:string,expectedVersion:number):Promise<void>
}
export type TrackingPublicationStore = { transaction<T>(work:(tx:TrackingPublicationTx)=>Promise<T>):Promise<T>; read(id:string):Promise<TrackingPublication|null>;readHead(scope:string):Promise<{id:string;version:number}|null> }
export type TrackingPublicationJournal={intent(record:TrackingPublication):Promise<void>;confirmed(record:TrackingPublication):Promise<void>}
/** Explicit manual publication only. The existing rating writer checks accepted catalogue state.
 * No Player/Club/League mutation, new player creation, economic writer or broad synchronization.
 */
export async function publishAcceptedRosterObservation(store:TrackingPublicationStore,input:{
 approved:false|{decisionReference:string;snapshotId:string};expectedHead:string|null;expectedHeadVersion:number;snapshot:RosterSnapshot;previous:RosterSnapshot|null;
 summary:TrackingDashboard;ratings:NormalizedPlayer[];source:EaCatalogBatchProvenance;journal:TrackingPublicationJournal;gameEaIds?:string[]
}){
 const {snapshot,previous,ratings,source,summary}=input
 if(makeRosterSnapshot(snapshot).id!==snapshot.id||previous&&makeRosterSnapshot(previous).id!==previous.id)throw Error('EA_TRACKING_PUBLICATION_SNAPSHOT_HASH_MISMATCH')
 if(!input.approved||input.approved.snapshotId!==snapshot.id||!input.approved.decisionReference.trim())throw Error('EA_TRACKING_MANUAL_APPROVAL_REQUIRED')
 if(!Number.isSafeInteger(input.expectedHeadVersion)||input.expectedHeadVersion<0||(input.expectedHead===null)!==(input.expectedHeadVersion===0))throw Error('EA_TRACKING_EXPECTED_HEAD_VERSION_REQUIRED')
 const diff=compareRosterSnapshots(previous,snapshot)
 if(!diff.accepted||summary.snapshotId!==snapshot.id||summary.players!==snapshot.players.length||source.eaGameVersion!==snapshot.scope.edition||
   source.totalItems!==snapshot.players.length||source.catalogVersion!==snapshot.rosterVersion)throw Error('EA_TRACKING_PUBLICATION_SOURCE_MISMATCH')
 const ids=new Set(snapshot.players.map(p=>p.eaId))
 if(ratings.length>50||new Set(ratings.map(p=>p.externalId)).size!==ratings.length||ratings.some(p=>!ids.has(p.externalId)))throw Error('EA_TRACKING_EXPLICIT_ACCEPTED_RATING_BATCH_REQUIRED')
 // A roster observation does not relabel a Squads/save as the EA Ratings provider.
 if(ratings.length&&snapshot.scope.kind!=='EA_RATINGS')throw Error('EA_TRACKING_RATINGS_WRITER_SOURCE_KIND_MISMATCH')
 const sourcePlayers=new Map(snapshot.players.map(p=>[p.eaId,p]))
 if(trackNormalizedEaPlayers(ratings).some(p=>trackingHash(p)!==trackingHash(sourcePlayers.get(p.eaId))))throw Error('EA_TRACKING_RATING_PATCH_NOT_BOUND_TO_SNAPSHOT')
 const scopeKey=trackingScopeKey(snapshot.scope)
 const gameState=input.gameEaIds?buildEaGameProjection(snapshot,previous,input.gameEaIds):undefined
 const publicationSummary:TrackingDashboard={...summary,processingScope:snapshot.scope.population==='MEN'?'MEN':'MIXED_ARCHIVE'}
 const body={scopeKey,parentId:input.expectedHead,snapshotId:snapshot.id,summary:publicationSummary,eaIds:ratings.map(p=>p.externalId).sort(),decisionReference:input.approved.decisionReference,ratingBatchHash:trackingHash({ratings,expectedHeadVersion:input.expectedHeadVersion}),...(gameState?{gameState}:{})}
 const record:TrackingPublication={id:trackingHash(body),...body}
 await input.journal.intent(record)
 await store.transaction(async tx=>{
  const existing=await tx.record(record.id)
  if(existing){if(trackingHash(existing)!==trackingHash(record))throw Error('EA_TRACKING_RECEIPT_COLLISION');if(await tx.head(scopeKey)!==record.id)throw Error('EA_TRACKING_PUBLICATION_NO_LONGER_SELECTED');return}
  if(await tx.head(scopeKey)!==input.expectedHead)throw Error('EA_TRACKING_HEAD_CONFLICT')
  if(gameState)await tx.assertGameIdentities(gameState.players)
  if(ratings.length)await tx.persistAcceptedRatings(ratings,source)
  await tx.insert(record);await tx.select(scopeKey,input.expectedHead,record.id,input.expectedHeadVersion)
 })
 // Independent read: never retry on connection failure or an indeterminate commit.
 const confirmed=await store.read(record.id)
 const selected=await store.readHead(scopeKey)
 if(!confirmed||trackingHash(confirmed)!==trackingHash(record)||selected?.id!==record.id)throw Error('EA_TRACKING_CONFIRMATION_FAILED_RECONCILE_ONLY')
 await input.journal.confirmed(record)
 return{status:'INDEPENDENT_READ_CONFIRMED',receiptId:record.id,acceptedRatings:ratings.length,playerMutations:0,automaticWrites:false}
}
export async function reconcileRosterPublication(store:TrackingPublicationStore,id:string){const record=await store.read(id),head=record?await store.readHead(record.scopeKey):null;return{record,head,state:record?head?.id===id?'SELECTED':'RECORDED_NOT_SELECTED':'NOT_RECORDED',writes:0}}
export async function rollbackRosterSelection(store:TrackingPublicationStore,scope:string,expectedHead:string,parentId:string,expectedVersion:number,decisionReference:string,journal:TrackingPublicationJournal){
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<1)throw Error('EA_TRACKING_EXPECTED_HEAD_VERSION_REQUIRED')
 if(!decisionReference.trim())throw Error('EA_TRACKING_MANUAL_APPROVAL_REQUIRED')
 const parent=await store.read(parentId)
 if(!parent||parent.scopeKey!==scope)throw Error('EA_TRACKING_ROLLBACK_CONFLICT')
 const body={scopeKey:scope,parentId:expectedHead,restoredPublicationId:parentId,snapshotId:parent.snapshotId,summary:parent.summary,eaIds:[] as string[],decisionReference,ratingBatchHash:trackingHash({rollbackTarget:parentId,expectedVersion})}
 const rollback:TrackingPublication={id:trackingHash(body),...body}
 await journal.intent(rollback)
 await store.transaction(async tx=>{const current=await tx.record(expectedHead),target=await tx.record(parentId);if(!current||!target||current.scopeKey!==scope||current.parentId!==parentId||trackingHash(target)!==trackingHash(parent)||await tx.head(scope)!==expectedHead)throw Error('EA_TRACKING_ROLLBACK_CONFLICT');await tx.insert(rollback);await tx.select(scope,expectedHead,rollback.id,expectedVersion)})
 const confirmed=await store.read(rollback.id),selected=await store.readHead(scope);if(!confirmed||trackingHash(confirmed)!==trackingHash(rollback)||selected?.id!==rollback.id)throw Error('EA_TRACKING_CONFIRMATION_FAILED_RECONCILE_ONLY')
 await journal.confirmed(rollback)
 return{status:'PREVIOUS_METADATA_SNAPSHOT_RESTORED',receiptId:rollback.id,playerMutations:0}
}
