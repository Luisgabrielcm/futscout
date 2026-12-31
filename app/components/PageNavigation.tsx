'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createContext, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { internalHref, navigationSection, sectionReturnHref, type NavigationCrumb } from '../../lib/internalNavigation'
import UiButton, { buttonClass } from './UiButton'
import { afterNavigationRender, canReturnInternally, installInternalNavigation, useNavigationRevision } from './internalNavigationStore'
import { useFavoriteLists, useSquads } from './useScoutWorkspace'
import styles from './PageNavigation.module.css'

type Trail = { key: string; items: NavigationCrumb[]; fallbackHref?: string }
const TrailContext = createContext<{ trail: Trail | null; setTrail: (trail: Trail | null) => void } | null>(null)

/** Names and entity URLs come from the page's existing verified reader, never from a slug guess. */
export function PageTrail({ items, fallbackHref }: { items: NavigationCrumb[]; fallbackHref?: string }) {
  return <Suspense fallback={null}><RegisteredTrail items={items} fallbackHref={fallbackHref} /></Suspense>
}
function RegisteredTrail({ items, fallbackHref }: { items: NavigationCrumb[]; fallbackHref?: string }) {
  const context = useContext(TrailContext), encoded = JSON.stringify(items)
  const pathname = usePathname(), query = useSearchParams().toString()
  const setTrail = context?.setTrail
  useEffect(() => {
    setTrail?.({key:pathname+(query?'?'+query:''),items:JSON.parse(encoded),fallbackHref})
    return () => setTrail?.(null)
  },[encoded,fallbackHref,setTrail,pathname,query])
  return null
}
export default function PageNavigationScope({ locale, children }: { locale: 'pt' | 'en'; children: ReactNode }) {
  const [trail,setTrail] = useState<Trail | null>(null)
  const value = useMemo(() => ({trail,setTrail}),[trail])
  return <TrailContext.Provider value={value}><Suspense fallback={null}><Navigation locale={locale} /></Suspense>{children}</TrailContext.Provider>
}

function Navigation({ locale }: { locale: 'pt' | 'en' }) {
  const pathname = usePathname(), query = useSearchParams().toString(), router = useRouter(), pt = locale === 'pt'
  const context = useContext(TrailContext), revision = useNavigationRevision()
  const lists = useFavoriteLists(), squads = useSquads()
  const [heading,setHeading] = useState<{path:string;label:string}>({path:'',label:''})
  useEffect(installInternalNavigation,[])
  const key = pathname + (query ? '?'+query : '')
  const trail = context?.trail?.key === key ? context.trail : null
  useEffect(() => { afterNavigationRender() },[key,revision])
  useEffect(() => {
    // Automatic current-page label for future routes; explicit trails supply deeper verified identities.
    if (trail) return
    const content = document.getElementById('main-content')
    if (!content) return
    const read = () => {
      const label = content.querySelector('main h1')?.textContent?.trim() ?? ''
      setHeading(previous => previous.path === pathname && previous.label === label ? previous : {path:pathname,label})
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(content,{childList:true,subtree:true,characterData:true})
    return () => observer.disconnect()
  },[pathname,trail])
  if (pathname === `/${locale}` || pathname === `/${locale}/`) return null
  const section = navigationSection(pathname,locale), params = new URLSearchParams(query)
  const activeContext = params.get('membershipContext') ?? params.get('context')
  const sectionHref = section.href + (activeContext === 'REAL' || activeContext === 'GAME'
    ? `?${['favoritos','elencos','comparar'].includes(section.segment)?'context':'membershipContext'}=${activeContext}` : '')
  const selectedList = section.segment === 'favoritos' ? lists.find(x => x.id === params.get('list')) : undefined
  const selectedSquad = section.segment === 'elencos' ? squads.find(x => x.id === params.get('squad')) : undefined
  const selectedName = selectedList?.name ?? selectedSquad?.name
  const label = heading.path === pathname ? heading.label : ''
  const items = trail?.items ?? (selectedName ? [{label:section.label!,href:sectionHref},{label:selectedName}]
    : pathname.split('/').filter(Boolean).length > 2 && section.label ? [{label:section.label,href:sectionHref},{label:label || (pt ? 'Página atual' : 'Current page')}]
    : [{label:section.label || label || (pt ? 'Página atual' : 'Current page')}])
  const fallback = trail?.fallbackHref ?? sectionReturnHref(pathname,query,locale)
  function back() {
    if (canReturnInternally()) router.back()
    else router.replace(internalHref(fallback,location.origin) ?? `/${locale}`)
  }
  return <header className={styles.navigation}>
    <nav className={styles.controls} aria-label={pt ? 'Navegação da página' : 'Page navigation'}>
      <UiButton type="button" variant="secondary" onClick={back}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7" /></svg>
        {pt ? 'Voltar' : 'Back'}
      </UiButton>
      <Link className={buttonClass('secondary')} href={`/${locale}`} prefetch={false}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></svg>
        {pt ? 'Início' : 'Home'}
      </Link>
    </nav>
    {pathname !== `/${locale}/comparar` && <nav className={styles.breadcrumbs} aria-label={pt ? 'Caminho de navegação' : 'Breadcrumb'}><ol>
      {items.filter(x => x.label).map((item,index,array) => <li key={index}>
        {index > 0 && <span aria-hidden="true">›</span>}
        {index < array.length-1 && item.href && internalHref(item.href,'https://futscout.invalid') ? <Link href={item.href} prefetch={false}>{item.label}</Link> : <span aria-current={index === array.length-1 ? 'page' : undefined}>{item.label}</span>}
      </li>)}
    </ol></nav>}
  </header>
}
