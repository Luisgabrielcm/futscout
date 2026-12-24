import 'server-only'
import {joinedPublicReadAdapter} from '../lib/prisma'
import type {PrismaClient} from '../app/generated/prismaJoined/client'

let pending:Promise<PrismaClient|undefined>|undefined
const globals=globalThis as unknown as {futscoutJoinedClients?:WeakMap<object,Promise<PrismaClient>>}
const clients=globals.futscoutJoinedClients??=new WeakMap()
/** Opt-in SELECTs only. Writers and caller-owned transactions keep the original
 * client. Lateral relation aggregation avoids per-table network round trips. */
export function relationalReadClient(batchSize=1):Promise<PrismaClient|undefined> {
  // Small identity reads save network round trips; broad lateral aggregates
  // cost more database CPU under load. Preserve the primary batched strategy.
  if(!Number.isSafeInteger(batchSize)||batchSize<1||batchSize>2)return Promise.resolve(undefined)
  if (!pending) pending=(async()=>{
    const shared=joinedPublicReadAdapter()
    if (!shared) return undefined
    const existing=clients.get(shared.pool)
    if(existing)return existing
    const create=import('../app/generated/prismaJoined/client').then(({PrismaClient})=>new PrismaClient({adapter:shared.adapter}))
      .catch(error=>{clients.delete(shared.pool);throw error})
    clients.set(shared.pool,create)
    return create
  })().catch(error=>{pending=undefined;throw error})
  return pending
}
