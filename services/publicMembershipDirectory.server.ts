import 'server-only'
import {jointHash,jointReadConfiguration} from '../lib/jointTransferContexts'
import {directoryJointSelection,type DirectoryJointSelection} from '../lib/publicMembershipProjection'
import {readJointTransferSelections} from './jointTransferRead.server'
import {currentPublicReadRevision,projectPublicRead,publicReadCompiling,publicReadScopeRevision,withPreparedMembershipBlocks,compiledMembershipProof,captureCompiledMembership} from './publicReadProjection.server'
import type {PublicBlockProof} from '../lib/publicReadPrefetch'

const finished=new Map<string,{rows:ReadonlyMap<string,DirectoryJointSelection>;proof:PublicBlockProof[]|null}>()
const pending=new Map<string,Promise<ReadonlyMap<string,DirectoryJointSelection>>>()
type Configuration=NonNullable<ReturnType<typeof jointReadConfiguration>>
async function membershipIds(config:Configuration):Promise<string[]|null>{
  if(config.source==='DATABASE_INDEX_FILE')return (await import('./jointReadScopeFile.server')).loadJointReadScopeFile(config.scopeHash)
  return config.source==='DATABASE_INDEX'?config.eaIds:null
}
function membershipScope(config:Configuration,ids:string[]){return jointHash([config.source==='INLINE'?jointHash(config.manifest):config.manifestHash,ids])}
async function readBlock(ids:string[],scope:string,offset:number,cached?:ReadonlyMap<string,DirectoryJointSelection>){
  const batch=ids.slice(offset,offset+200)
  const block=await projectPublicRead('membership:directory-block',[scope,offset],async()=>{
    if(cached)return batch.map(id=>{const row=cached.get(id);if(!row)throw Error('PUBLIC_DIRECTORY_INCOMPLETE');return row})
    const selected=await readJointTransferSelections(batch)
    if(selected.size!==batch.length)throw Error('PUBLIC_DIRECTORY_INCOMPLETE')
    return batch.map(id=>{const value=selected.get(id);if(!value)throw Error('PUBLIC_DIRECTORY_INCOMPLETE');return directoryJointSelection(value)})
  })
  if(block.length!==batch.length||block.some((row,index)=>row.eaId!==batch[index]))throw Error('PUBLIC_DIRECTORY_IDENTITY')
  return block
}

/** Fixed authenticated chunks keep one remote operation bounded. No caller IDs. */
export async function preparePublicMembershipChunk(slug:string){
  if(!/^membership-\d{6}$/.test(slug))throw Error('PUBLIC_DIRECTORY_CHUNK_INVALID')
  const offset=Number(slug.slice(11)),revision=publicReadScopeRevision(),config=jointReadConfiguration(process.env)
  if(offset%2000||offset>=100000||!revision||!config||!publicReadCompiling())throw Error('PUBLIC_DIRECTORY_CHUNK_INVALID')
  const ids=await membershipIds(config)
  if(!ids||offset>=ids.length)throw Error('PUBLIC_DIRECTORY_CHUNK_INVALID')
  const scope=membershipScope(config,ids)
  for(let start=offset;start<Math.min(offset+2000,ids.length);start+=200)await readBlock(ids,scope,start)
  if((await currentPublicReadRevision())?.token!==revision.token)throw Error('PUBLIC_READ_SOURCE_CHANGED')
}

export async function publicMembershipChunks(){
  const config=jointReadConfiguration(process.env),ids=config?await membershipIds(config):null
  return ids?Array.from({length:Math.ceil(ids.length/2000)},(_,i)=>'membership-'+String(i*2000).padStart(6,'0')):[]
}
function freeze(value:unknown,seen=new WeakSet<object>()) {
  if(!value||typeof value!=='object'||seen.has(value))return
  seen.add(value);for(const child of Object.values(value))freeze(child,seen);Object.freeze(value)
}
function immutable(rows:DirectoryJointSelection[]):ReadonlyMap<string,DirectoryJointSelection> {
  const map=new Map(rows.map(row=>{freeze(row);return [row.eaId,row] as const}))
  return new Proxy(map,{get(target,key){
    if(key==='set'||key==='clear'||key==='delete')return ()=>{throw Error('PUBLIC_DIRECTORY_READ_ONLY')}
    const value=Reflect.get(target,key,target)
    return typeof value==='function'?value.bind(target):value
  }})
}

/** The filter index contains public membership scalars, never source payloads.
 * Fixed-size verified blocks bound database transport and compilation memory.
 * A private immutable generation cache avoids re-decoding every block per query. */
export async function readPublicMembershipDirectory():Promise<ReadonlyMap<string,DirectoryJointSelection>> {
  const revision=publicReadScopeRevision(),config=jointReadConfiguration(process.env)
  if(!revision||!config)return immutable([...(await readJointTransferSelections()).values()].map(directoryJointSelection))
  const cached=finished.get(revision.token),compiling=publicReadCompiling()
  if(cached&&!compiling)return cached.rows
  if(cached?.proof&&compiling&&await captureCompiledMembership(cached.proof))return cached.rows
  if(pending.has(revision.token)&&!compiling)return pending.get(revision.token)!
  const build=async()=>{
    const ids=await membershipIds(config)
    const rows:DirectoryJointSelection[]=[]
    let proof:PublicBlockProof[]|null=null
    if(ids){
      const scope=membershipScope(config,ids)
      const blocks=Array.from({length:Math.ceil(ids.length/200)},(_,index)=>[scope,index*200] as const)
      await withPreparedMembershipBlocks(blocks,async()=>{
        // Two bounded workers overlap transport, never source validation or final ordering.
        const chunks: DirectoryJointSelection[][] = new Array(blocks.length)
        let cursor = 0, failed = false, failure: unknown
        const worker = async () => {
          while (!failed && cursor < blocks.length) {
            const index = cursor++
            try { chunks[index] = await readBlock(ids,scope,blocks[index][1],cached?.rows) }
            catch (error) { if (!failed) { failed = true; failure = error } }
          }
        }
        await Promise.all([worker(), worker()])
        if (failed) throw failure
        for (const chunk of chunks) rows.push(...chunk)
      })
      proof=compiledMembershipProof(blocks)
    }else rows.push(...[...(await readJointTransferSelections()).values()].map(directoryJointSelection))
    if((await currentPublicReadRevision())?.token!==revision.token)throw Error('PUBLIC_READ_SOURCE_CHANGED')
    const value=immutable(rows)
    finished.delete(revision.token);finished.set(revision.token,{rows:value,proof})
    while(finished.size>2)finished.delete(finished.keys().next().value!)
    return value
  }
  const work=build()
  if(!compiling&&pending.size<2){pending.set(revision.token,work);try{return await work}finally{pending.delete(revision.token)}}
  return work
}
