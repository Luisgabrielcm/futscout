import fs from 'node:fs/promises'
import path from 'node:path'
import {writeExclusiveDurable,publishRedStarReceipt} from './redStarReceipt'
import {trackingHash} from '../lib/eaRosterTracking'
import type {TrackingPublication,TrackingPublicationJournal} from './eaRosterPublication'

/** One durable intent per exact operation. An unfinished intent forbids automatic replay. */
export function fileRosterPublicationJournal(root:string,publish=publishRedStarReceipt):TrackingPublicationJournal{
 const file=(r:TrackingPublication)=>{if(!/^[a-f0-9]{64}$/.test(r.id))throw Error('EA_TRACKING_RECEIPT_ID_INVALID');return path.join(root,r.id+'.json')}
 return{
  intent:async r=>{await fs.mkdir(root,{recursive:true});try{await writeExclusiveDurable(file(r),JSON.stringify({status:'PENDING',record:r}))}catch(e){
   if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e
   const previous=JSON.parse(await fs.readFile(file(r),'utf8')) as {status:string;record:TrackingPublication}
   if(previous.status!=='INDEPENDENT_READ_CONFIRMED'||trackingHash(previous.record)!==trackingHash(r))throw Error('EA_TRACKING_PENDING_RECONCILE_BEFORE_REPLAY')
  }},
  confirmed:async r=>{await publish(file(r),JSON.stringify({status:'INDEPENDENT_READ_CONFIRMED',record:r}))}
 }
}
