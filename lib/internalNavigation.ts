/** Public, same-origin URLs only. Never use referrer/history.length as back authority. */
export const NAVIGATION_KEY = 'futscout:internal-navigation:v1'
export const NAVIGATION_MARK = '__futscout_navigation_v1'
export const NAVIGATION_VIEWS = ['futscout:catalog-view:v1', 'futscout:club-view:v1'] as const
export const NAVIGATION_DISCLOSURES = ['club-calendar-results'] as const
export type NavigationDisclosureKey = typeof NAVIGATION_DISCLOSURES[number]
const LIMIT = 80
export type NavigationMark = { session: string; id: string }
export type NavigationEntry = { id: string; href: string; previous: string | null; x: number; y: number; views: Record<string, string>;
  containers: Record<string,{x:number;y:number;tag:string}>; disclosures: Partial<Record<NavigationDisclosureKey,boolean>> }
export type NavigationLedger = { version: 1; session: string; current: string; entries: NavigationEntry[]; pending?: { from: string; href: string; at: number } }

export function internalHref(value: unknown, origin: string): string | null {
  if (typeof value !== 'string' || value.length > 8000 || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(value)) return null
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || !/^\/(pt|en)(?:\/|$)/.test(url.pathname) || /^\/(pt|en)\/(api|admin|_next)(?:\/|$)/.test(url.pathname)) return null
    return url.pathname + url.search + url.hash
  } catch { return null }
}
const validId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value)
export function navigationMark(value: unknown): NavigationMark | null {
  const mark = value && typeof value === 'object' ? (value as Record<string, unknown>)[NAVIGATION_MARK] : undefined
  return mark && typeof mark === 'object' && validId((mark as NavigationMark).session) && validId((mark as NavigationMark).id) ? mark as NavigationMark : null
}
export function parseNavigationLedger(raw: string | null, origin: string): NavigationLedger | null {
  if (!raw || raw.length > 1_000_000) return null
  try {
    const value = JSON.parse(raw)
    if (value.version !== 1 || !validId(value.session) || !validId(value.current) || !Array.isArray(value.entries) || value.entries.length > LIMIT) return null
    const entries: NavigationEntry[] = []
    for (const row of value.entries) {
      const href = internalHref(row?.href, origin)
      if (!href || !validId(row.id) || entries.some(x => x.id === row.id) || ![row.x,row.y].every(x => Number.isFinite(x) && x >= 0 && x <= 10_000_000)) return null
      const views: Record<string,string> = {}
      for (const key of NAVIGATION_VIEWS) if (typeof row.views?.[key] === 'string' && row.views[key].length <= 2000) views[key] = row.views[key]
      const containers: NavigationEntry['containers'] = {}
      for (const [key,value] of Object.entries(row.containers ?? {}).slice(0,16)) {
        const point=value as {x:number;y:number;tag:string}
        if (/^(?:\d{1,4}\.){0,15}\d{1,4}$/.test(key) && point && /^[A-Z]{1,16}$/.test(point.tag) &&
          [point.x,point.y].every(x=>Number.isFinite(x)&&x>=0&&x<=10_000_000)) containers[key]={x:point.x,y:point.y,tag:point.tag}
      }
      const disclosures: NavigationEntry['disclosures'] = {}
      for (const key of NAVIGATION_DISCLOSURES) if (typeof row.disclosures?.[key] === 'boolean') disclosures[key] = row.disclosures[key]
      entries.push({id:row.id,href,previous:validId(row.previous) ? row.previous : null,x:row.x,y:row.y,views,containers,disclosures})
    }
    if (!entries.some(x => x.id === value.current)) return null
    const pending = value.pending && validId(value.pending.from) && internalHref(value.pending.href, origin) && Number.isSafeInteger(value.pending.at)
      ? {from:value.pending.from,href:value.pending.href,at:value.pending.at} : undefined
    return {version:1,session:value.session,current:value.current,entries,pending}
  } catch { return null }
}
export function freshNavigation(session: string, id: string, href: string): NavigationLedger {
  return {version:1,session,current:id,entries:[{id,href,previous:null,x:0,y:0,views:{},containers:{},disclosures:{}}]}
}
export function currentNavigation(ledger: NavigationLedger) { return ledger.entries.find(x => x.id === ledger.current)! }
export function pushNavigation(ledger: NavigationLedger, id: string, href: string): NavigationLedger {
  return {...ledger,current:id,pending:undefined,entries:[...ledger.entries,{id,href,previous:ledger.current,x:0,y:0,views:{},containers:{},disclosures:{}}].slice(-LIMIT)}
}
export function navigationBackTarget(ledger: NavigationLedger | null, state: unknown, href: string, origin: string): NavigationEntry | null {
  if (!ledger) return null
  const mark = navigationMark(state), current = currentNavigation(ledger)
  if (!mark || mark.session !== ledger.session || mark.id !== current.id || current.href !== internalHref(href,origin)) return null
  const previous = ledger.entries.find(row => row.id === current.previous)
  return previous && previous.id !== current.id && internalHref(previous.href,origin) ? previous : null
}

export type NavigationCrumb = { label: string; href?: string }
const sections: Record<string, [string,string]> = {
  jogadores:['Jogadores','Players'],clubes:['Clubes','Clubs'],ligas:['Ligas','Leagues'],
  confederacoes:['Confederações','Confederations'],'selecoes-nacionais':['Seleções','National teams'],
  selecoes:['Países e nacionalidades','Countries and nationalities'],comparar:['Comparação','Comparison'],
  favoritos:['Favoritos','Favorites'],elencos:['Elencos','Squads'],historico:['Histórico','History'],
  creditos:['Créditos e licenças','Credits and licences'],mercado:['Mercado','Market'],
  transferencias:['Transferências','Transfers'],rankings:['Rankings','Rankings'],desafios:['Desafios de Modo Carreira','Career Mode challenges'],
}
export function navigationSection(pathname: string, locale: 'pt' | 'en') {
  const segment = pathname.split('/')[2] ?? ''
  return {segment,label:sections[segment]?.[locale === 'pt' ? 0 : 1],href:`/${locale}/${segment}`}
}
export function sectionReturnHref(pathname: string, query: string, locale: 'pt' | 'en') {
  const parts = pathname.split('/').filter(Boolean), q = new URLSearchParams(query), context = q.get('membershipContext') ?? q.get('context')
  if (parts.length <= 2 && !(parts[1] === 'favoritos' && q.has('list')) && !(parts[1] === 'elencos' && q.has('squad'))) return `/${locale}`
  const root = `/${locale}/${parts[1]}`
  const suffix = context === 'REAL' || context === 'GAME' ? `?${['favoritos','elencos','comparar'].includes(parts[1]) ? 'context' : 'membershipContext'}=${context}` : ''
  if (parts[1] === 'confederacoes' && parts.length > 3) return `/${locale}/confederacoes/${parts[2]}`
  if (parts[1] === 'jogadores' && parts[3] === 'historico') return `/${locale}/jogadores/${parts[2]}`
  if (parts[1] === 'jogadores' && parts[3] === 'vida-real') return root + '?membershipContext=REAL&economicContext=REAL'
  return root + suffix
}
