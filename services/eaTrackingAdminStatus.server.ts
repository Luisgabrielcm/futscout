import 'server-only'
import fs from 'node:fs/promises'
import path from 'node:path'
import { readTrackingDashboard } from './eaRosterTrackingStore'
import type { TrackingPublication } from './eaRosterPublication'

export async function readLocalEaTrackingAdminStatus() {
  if(process.env.NODE_ENV==='production'){
    if(process.env.FUTSCOUT_EA_TRACKING_METADATA_READ_ENABLED!=='1')throw Error('EA_TRACKING_PRODUCTION_METADATA_READ_DISABLED')
    const {prisma}=await import('../lib/prisma')
    const rows=await prisma.$queryRaw<{payload:TrackingPublication;version:number}[]>`SELECT p."payload",h."version" FROM "EaRosterTrackingHead" h JOIN "EaRosterTrackingPublication" p ON p."id"=h."publicationId" WHERE p."payload"->'summary'->>'processingScope'='MEN' ORDER BY p."createdAt" DESC LIMIT 1`
    const record=rows[0]?.payload
    return{tracking:record?.summary??null,detection:null,operationalError:null,databaseWritesEnabled:false,databaseSynchronizationActivated:false,metadataReceiptId:record?.id??null,metadataSelectionVersion:rows[0]?.version??null}
  }
  // Vercel cannot read the local worker's disk. A future authenticated DB projection
  // must be approved before production activation; never invent a local fallback.
  const root = process.env.FUTSCOUT_EA_TRACKING_DIR
  if (process.env.FUTSCOUT_EA_TRACKING_LOCAL_READ_ENABLED !== '1' || !root || !path.isAbsolute(root)) throw Error('EA_TRACKING_ADMIN_LOCAL_READ_DISABLED')
  const tracking = await readTrackingDashboard(root)
  let detection: unknown = null
  try {
    const file=path.join(root,'detection-status.json');if((await fs.stat(file)).size>65536)throw Error('EA_TRACKING_STATUS_TOO_LARGE')
    const data = JSON.parse(await fs.readFile(file,'utf8')) as {checkedAt:string;results:{source:string;edition:string;status:string;bytes:number}[]}
    let pendingReview=0
    try{const inbox=path.join(root,'pending-detections.json');if((await fs.stat(inbox)).size>65536)throw Error('EA_TRACKING_STATUS_TOO_LARGE');pendingReview=Object.keys(JSON.parse(await fs.readFile(inbox,'utf8'))).length}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    detection={checkedAt:data.checkedAt,pendingReview,signals:data.results.slice(0,32).map(r=>({source:r.source,edition:r.edition,status:r.status,bytes:r.bytes}))}
  } catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  let operationalError: {code:string;at:string}|null=null
  try {
    const file=path.join(root,'error-status.json');if((await fs.stat(file)).size>65536)throw Error('EA_TRACKING_STATUS_TOO_LARGE')
    const data=JSON.parse(await fs.readFile(file,'utf8')) as {code:string;at:string}
    operationalError={code:/^EA_TRACKING_[A-Z_]+$/.test(data.code)?data.code:'EA_TRACKING_OPERATION_FAILED',at:data.at}
  } catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
  return { tracking, detection, operationalError, databaseWritesEnabled: false, databaseSynchronizationActivated: false }
}
