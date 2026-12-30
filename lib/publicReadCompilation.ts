import {encodePublicRead} from './publicReadCodec'
import {nationalityCountryProjectionKind} from './nationalityMembership'
type Context = 'GAME' | 'REAL'
export const publicDirectorySections=['countries','options','featured','clubs','leagues','overall-desc','potential-desc','value-desc','wage-desc','age-asc','name-asc'] as const
export type PublicDirectorySection=typeof publicDirectorySections[number]
export type PublicCompilationTask =
  | { kind: 'player'; slug: string }
  | { kind: 'membership'; slug: string }
  | { kind: 'club'; slug: string; context: Context }
  | { kind: 'league'; slug: string; context: Context }
  | { kind: 'directory'; context: Context; locale: 'pt' | 'en'; section?:PublicDirectorySection }

/** Fixed readers only. The remote caller cannot supply SQL, payloads or module names. */
export function parsePublicCompilationTasks(manifest: string): PublicCompilationTask[] {
  const rows: unknown = JSON.parse(manifest)
  if (!Array.isArray(rows) || !rows.length || rows.length > 4) throw Error('PUBLIC_COMPILE_TASK_LIMIT')
  const tasks: PublicCompilationTask[] = rows.map(row => {
    if (!row || typeof row !== 'object') throw Error('PUBLIC_COMPILE_TASK_INVALID')
    const r = row as Record<string, unknown>
    if(r.kind==='membership'&&Object.keys(r).sort().join()==='kind,slug'&&typeof r.slug==='string'&&/^membership-\d{6}$/.test(r.slug)&&Number(r.slug.slice(11))%2000===0&&Number(r.slug.slice(11))<100000)return {kind:r.kind,slug:r.slug}
    if (r.kind === 'player' && Object.keys(r).sort().join() === 'kind,slug' && typeof r.slug === 'string' && /^[a-z0-9-]{1,180}$/.test(r.slug)) return {kind:r.kind,slug:r.slug}
    if ((r.kind === 'club' || r.kind === 'league') && Object.keys(r).sort().join() === 'context,kind,slug' &&
      typeof r.slug === 'string' && /^[a-z0-9-]{1,180}$/.test(r.slug) && (r.context === 'GAME' || r.context === 'REAL')) return {kind:r.kind,slug:r.slug,context:r.context}
    if (r.kind === 'directory' && ['context,kind,locale','context,kind,locale,section'].includes(Object.keys(r).sort().join()) && (r.context === 'GAME' || r.context === 'REAL') && (r.locale === 'pt' || r.locale === 'en')&&
      (r.section===undefined||publicDirectorySections.includes(r.section as PublicDirectorySection))) return {kind:r.kind,context:r.context,locale:r.locale,...(r.section===undefined?{}:{section:r.section as PublicDirectorySection})}
    throw Error('PUBLIC_COMPILE_TASK_INVALID')
  })
  if (new Set(tasks.map(task=>JSON.stringify(task))).size !== tasks.length) throw Error('PUBLIC_COMPILE_DUPLICATE_TASK')
  if(tasks.some(task=>task.kind==='membership'||task.kind==='directory')&&tasks.length!==1)throw Error('PUBLIC_COMPILE_TASK_LIMIT')
  return tasks
}

/** Root digests are stable whether nested caches were already prepared or not. */
export function publicCompilationRootKinds(tasks: readonly PublicCompilationTask[]): Set<string> {
  const roots = new Set(tasks.flatMap(task => task.kind === 'player' ? ['player:game','player:real']
    : task.kind === 'membership' ? ['membership:directory-block']
    : task.kind === 'club' ? ['clubs:profile','clubs:roster'] : task.kind === 'league' ? ['leagues:profile']
    : task.section?[task.section==='countries'?nationalityCountryProjectionKind:task.section==='options'?'search:options':task.section==='featured'?'players:featured':task.section==='clubs'?'clubs:list':task.section==='leagues'?(task.context==='GAME'?'leagues:game':'leagues:list'):'players:page']
    : [nationalityCountryProjectionKind,'search:options','players:featured','players:page','clubs:list',task.context === 'GAME' ? 'leagues:game' : 'leagues:list']))
  if(tasks.some(task=>task.kind==='directory'&&task.context==='GAME'&&(!task.section||task.section==='featured')))roots.add('home:discovery')
  if(tasks.some(task=>task.kind==='directory'&&(!task.section||task.section==='options')))roots.add('search:entities')
  return roots
}

export type PreparedCompilationRoot={revision:string;kind:string;input:string;digest:string;validUntil:string}
export type PreparedCompilation={schema:1;tasks:PublicCompilationTask[];manifest:string;records:number;skipped:string[];roots:PreparedCompilationRoot[]}
/** Only complete receipts from this exact task batch may avoid compilation. */
export function preparedCompilation(value:unknown,tasks:PublicCompilationTask[],now:Date):PreparedCompilation|null {
  if(!value||typeof value!=='object')return null
  const v=value as PreparedCompilation,hash=/^[a-f0-9]{64}$/
  if(v.schema!==1||encodePublicRead(v.tasks)!==encodePublicRead(tasks)||!hash.test(v.manifest)||!Number.isSafeInteger(v.records)||v.records<1||
    !Array.isArray(v.skipped)||v.skipped.some(k=>typeof k!=='string')||!Array.isArray(v.roots)||!v.roots.length||v.roots.length>128)return null
  const kinds=publicCompilationRootKinds(tasks)
  if(v.records<v.roots.length||v.skipped.some(k=>kinds.has(k))||v.roots.some(r=>!r||!hash.test(r.revision)||!kinds.has(r.kind)||!hash.test(r.input)||!hash.test(r.digest)||!Number.isFinite(Date.parse(r.validUntil))||Date.parse(r.validUntil)<=now.getTime())||
    [...kinds].some(k=>!v.roots.some(r=>r.kind===k))||new Set(v.roots.map(r=>JSON.stringify([r.revision,r.kind,r.input]))).size!==v.roots.length)return null
  return v
}
/** Root bytes, not just a task marker, must still exist and pass integrity. */
export function preparedCompilationRootsValid(receipt:PreparedCompilation,rows:(PreparedCompilationRoot&{payload:string})[],now:Date,digest:(value:string)=>string):boolean {
  if(rows.length!==receipt.roots.length)return false
  const roots=new Map(receipt.roots.map(r=>[JSON.stringify([r.revision,r.kind,r.input]),r]))
  const seen=new Set<string>()
  return rows.every(row=>{const key=JSON.stringify([row.revision,row.kind,row.input]),r=roots.get(key);if(!r||seen.has(key))return false;seen.add(key)
    return r.digest===row.digest&&r.validUntil===row.validUntil&&Date.parse(row.validUntil)>now.getTime()&&typeof row.payload==='string'&&
      Buffer.byteLength(row.payload)<=1_800_000&&digest(JSON.stringify([row.payload,row.validUntil]))===row.digest
  })
}


