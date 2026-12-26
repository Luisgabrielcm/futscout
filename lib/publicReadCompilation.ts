type Context = 'GAME' | 'REAL'
export type PublicCompilationTask =
  | { kind: 'player'; slug: string }
  | { kind: 'membership'; slug: string }
  | { kind: 'club'; slug: string; context: Context }
  | { kind: 'league'; slug: string; context: Context }
  | { kind: 'directory'; context: Context; locale: 'pt' | 'en' }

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
    if (r.kind === 'directory' && Object.keys(r).sort().join() === 'context,kind,locale' && (r.context === 'GAME' || r.context === 'REAL') && (r.locale === 'pt' || r.locale === 'en')) return {kind:r.kind,context:r.context,locale:r.locale}
    throw Error('PUBLIC_COMPILE_TASK_INVALID')
  })
  if (new Set(tasks.map(task=>JSON.stringify(task))).size !== tasks.length) throw Error('PUBLIC_COMPILE_DUPLICATE_TASK')
  if(tasks.some(task=>task.kind==='membership'||task.kind==='directory')&&tasks.length!==1)throw Error('PUBLIC_COMPILE_TASK_LIMIT')
  return tasks
}

/** Root digests are stable whether nested caches were already prepared or not. */
export function publicCompilationRootKinds(tasks: readonly PublicCompilationTask[]): Set<string> {
  return new Set(tasks.flatMap(task => task.kind === 'player' ? ['player:game','player:real']
    : task.kind === 'membership' ? ['membership:directory-block']
    : task.kind === 'club' ? ['clubs:profile','clubs:roster'] : task.kind === 'league' ? ['leagues:profile']
    : ['countries:list','search:options','players:featured','players:page','clubs:list',task.context === 'GAME' ? 'leagues:game' : 'leagues:list']))
}

