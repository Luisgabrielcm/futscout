'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { accountScopedStorage } from '../../lib/accounts/browserBridge'
import { NAVIGATION_KEY, NAVIGATION_MARK, NAVIGATION_VIEWS, NAVIGATION_DISCLOSURES, currentNavigation, freshNavigation,
  internalHref, navigationBackTarget, navigationMark, parseNavigationLedger, pushNavigation,
  type NavigationDisclosureKey, type NavigationLedger } from '../../lib/internalNavigation'

let ledger: NavigationLedger | null = null
let revision = 0
let installed = false
let restoring = false
let restoreStop: (() => void) | undefined
const subscribers = new Set<() => void>()
const href = () => location.pathname + location.search + location.hash
let notificationQueued=false
const notify = () => {
  revision++
  // Next may call pushState from an insertion effect. Keep the ledger synchronous,
  // but notify React subscribers after that commit stack has finished.
  if(notificationQueued)return
  notificationQueued=true
  queueMicrotask(()=>{notificationQueued=false;for(const listener of subscribers)listener()})
}
const subscribe = (listener: () => void) => { subscribers.add(listener); return () => { subscribers.delete(listener) } }
const snapshot = () => revision
const serverSnapshot = () => 0
const uuid = () => crypto.randomUUID()
function persist() { if (ledger) try { sessionStorage.setItem(NAVIGATION_KEY,JSON.stringify(ledger)) } catch { /* In-memory history remains usable in this document. */ } }
function checkpoint() {
  if (!ledger || restoring) return
  const entry = currentNavigation(ledger)
  entry.x = Math.max(0,window.scrollX); entry.y = Math.max(0,window.scrollY)
  for (const key of NAVIGATION_VIEWS) if (!(key in entry.views)) try { entry.views[key] = accountScopedStorage()?.getItem(key) ?? '' } catch { /* Preferences are never cleared. */ }
}
function markState(state: unknown, value: NavigationLedger) {
  // Native callers using primitive/array states retain their exact semantics.
  if (state !== null && (typeof state !== 'object' || Array.isArray(state) || Object.getPrototypeOf(state) !== Object.prototype)) return state
  return {...state as object,[NAVIGATION_MARK]:{session:value.session,id:value.current}}
}
function restorePosition() {
  restoreStop?.()
  if (!ledger) return
  const entry = currentNavigation(ledger), target = {id:entry.id,x:entry.x,y:entry.y,containers:entry.containers}
  restoring = true
  let frame = 0
  const apply = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      if (ledger?.current !== target.id) return
      for (const [path,point] of Object.entries(target.containers)) {
        let node: Element | undefined | null = document.querySelector('main')
        for (const index of path.split('.')) node = node?.children[Number(index)]
        if (node instanceof HTMLElement && node.tagName === point.tag) node.scrollTo({left:point.x,top:point.y,behavior:'instant'})
      }
      window.scrollTo({left:target.x,top:target.y,behavior:'instant'})
    })
  }
  const observer = new ResizeObserver(apply)
  const stop = () => { restoring = false; observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(timer)
    for (const event of ['wheel','touchstart','pointerdown','keydown']) window.removeEventListener(event,stop,true)
    if (restoreStop === stop) restoreStop = undefined
  }
  const timer = setTimeout(stop,5000)
  restoreStop = stop
  for (const event of ['wheel','touchstart','pointerdown','keydown']) window.addEventListener(event,stop,{capture:true,once:true})
  observer.observe(document.documentElement); apply()
}

/** Wrap only the public History API, preserving every Next.js state property and original method. */
export function installInternalNavigation() {
  if (installed) return () => {}
  installed = true
  let active = true
  const originalPush = history.pushState, originalReplace = history.replaceState
  let raw: string | null = null
  try { raw = sessionStorage.getItem(NAVIGATION_KEY) } catch { /* Private-mode/blocked storage. */ }
  const stored = parseNavigationLedger(raw,location.origin), mark = navigationMark(history.state), here = internalHref(href(),location.origin)
  const reload = performance.getEntriesByType('navigation').some(x => (x as PerformanceNavigationTiming).type === 'reload')
  const resumable = stored && mark?.session === stored.session && stored.entries.some(x => x.id === mark.id && x.href === here)
  let referrer: string | null = null
  try { const url = new URL(document.referrer); if (url.origin === location.origin) referrer = url.pathname + url.search + url.hash } catch { /* No usable internal origin. */ }
  const pending = stored?.pending
  const nativeTransition = !reload && stored && pending && Date.now() - pending.at >= 0 && Date.now() - pending.at < 60_000 && pending.href === here &&
    stored.entries.some(x => x.id === pending.from && x.href.split('#')[0] === referrer?.split('#')[0])
  ledger = resumable ? {...stored,current:mark!.id,pending:undefined} : nativeTransition
    ? pushNavigation({...stored!,current:pending!.from},uuid(),here!) : freshNavigation(uuid(),uuid(),here ?? '/pt')
  originalReplace.call(history,markState(history.state,ledger),'',location.href)
  persist(); notify()
  if (resumable) restorePosition()

  function push(this: History, data: unknown, unused: string, url?: string | URL | null) {
    if (!active || this !== history || !ledger) return originalPush.call(this,data,unused,url)
    checkpoint()
    let target: string | null = null
    try { const next = new URL(url ?? location.href,location.href); if (next.origin === location.origin) target = internalHref(next.pathname+next.search+next.hash,location.origin) } catch { /* Native method reports an invalid URL. */ }
    if (!target) return originalPush.call(this,data,unused,url)
    const next = pushNavigation(ledger,uuid(),target)
    originalPush.call(this,markState(data,next),unused,url)
    restoreStop?.(); ledger = next; persist(); notify()
  }
  function replace(this: History, data: unknown, unused: string, url?: string | URL | null) {
    if (!active || this !== history || !ledger) return originalReplace.call(this,data,unused,url)
    let target: string | null = null
    try { const next = new URL(url ?? location.href,location.href); if (next.origin === location.origin) target = internalHref(next.pathname+next.search+next.hash,location.origin) } catch { /* Preserve native errors. */ }
    if (!target) return originalReplace.call(this,data,unused,url)
    const incoming = navigationMark(data)
    const known = incoming?.session === ledger.session && ledger.entries.find(x => x.id === incoming.id && x.href === target)
    const next = {...ledger,current:known ? known.id : ledger.current,pending:undefined,
      entries:ledger.entries.map(x => x.id === (known ? known.id : ledger!.current) ? {...x,href:target!} : x)}
    originalReplace.call(this,markState(data,next),unused,url)
    const returning = next.current !== ledger.current
    ledger = next; persist(); notify(); if (returning) restorePosition()
  }
  history.pushState = push; history.replaceState = replace
  function pop() {
    if (!ledger) return
    const mark = navigationMark(history.state), target = internalHref(href(),location.origin)
    const known = mark?.session === ledger.session && ledger.entries.some(x => x.id === mark.id && x.href === target)
    ledger = known ? {...ledger,current:mark!.id,pending:undefined} : freshNavigation(uuid(),uuid(),target ?? '/pt')
    if (!known) originalReplace.call(history,markState(history.state,ledger),'',location.href)
    persist(); notify(); if (known) restorePosition()
  }
  function hash() {
    const target = internalHref(href(),location.origin)
    if (!ledger || !target || currentNavigation(ledger).href === target) return
    ledger = pushNavigation(ledger,uuid(),target)
    originalReplace.call(history,markState(history.state,ledger),'',location.href); persist(); notify()
  }
  function pendingLink(event: MouseEvent) {
    checkpoint()
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
    if (!ledger || !link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.hasAttribute('download') || link.target && link.target !== '_self') return
    const url = new URL(link.href,location.href), target = url.origin === location.origin ? internalHref(url.pathname+url.search+url.hash,location.origin) : null
    if (!target) return
    const pending = {from:ledger.current,href:target,at:Date.now()}; ledger.pending = pending; persist()
    queueMicrotask(() => { if (event.defaultPrevented && ledger?.pending === pending) { delete ledger.pending; persist() } })
  }
  function pendingForm(event: SubmitEvent) {
    const form = event.target
    if (!ledger || event.defaultPrevented || !(form instanceof HTMLFormElement)) return
    const method = event.submitter?.getAttribute('formmethod') ?? form.method
    const targetWindow = event.submitter?.getAttribute('formtarget') ?? form.target
    if (method.toLowerCase() !== 'get' || targetWindow && targetWindow !== '_self') return
    const url = new URL(event.submitter?.getAttribute('formaction') ?? form.action,location.href)
    if (url.origin !== location.origin) return
    const query = new URLSearchParams()
    for (const [key,value] of new FormData(form,event.submitter as HTMLButtonElement | null)) if (typeof value === 'string') query.append(key,value)
    url.search = query.toString()
    const target = internalHref(url.pathname+url.search+url.hash,location.origin)
    if (target) { checkpoint(); ledger.pending = {from:ledger.current,href:target,at:Date.now()}; persist() }
  }
  let scrollTimer: ReturnType<typeof setTimeout> | undefined
  const scroll = (event?: Event) => {
    if (restoring) return
    if (ledger && event?.target && event.target instanceof HTMLElement) {
      const root = event.target.closest('main'), path: number[] = []
      let node: Element | null = event.target
      while (root && node && node !== root && path.length < 16) {
        const parent: Element | null = node.parentElement
        if (!parent) break
        path.unshift(Array.prototype.indexOf.call(parent.children,node)); node = parent
      }
      const key=path.join('.'), points=currentNavigation(ledger).containers
      if(root && node===root && path.length && (key in points || Object.keys(points).length < 16))
        points[key]={x:Math.max(0,event.target.scrollLeft),y:Math.max(0,event.target.scrollTop),tag:event.target.tagName}
    }
    checkpoint(); if (!scrollTimer) scrollTimer = setTimeout(() => { scrollTimer = undefined; persist() },600)
  }
  const hide = () => { checkpoint(); persist() }
  window.addEventListener('popstate',pop); window.addEventListener('hashchange',hash)
  window.addEventListener('scroll',scroll,{passive:true,capture:true}); window.addEventListener('pagehide',hide)
  document.addEventListener('click',pendingLink,true); document.addEventListener('submit',pendingForm)
  return () => {
    if (!active) return
    active = false
    hide(); clearTimeout(scrollTimer); restoreStop?.()
    if (history.pushState === push) history.pushState = originalPush
    if (history.replaceState === replace) history.replaceState = originalReplace
    window.removeEventListener('popstate',pop); window.removeEventListener('hashchange',hash)
    window.removeEventListener('scroll',scroll,true); window.removeEventListener('pagehide',hide)
    document.removeEventListener('click',pendingLink,true); document.removeEventListener('submit',pendingForm)
    installed = false
  }
}
export function canReturnInternally() { return !!ledger && !!navigationBackTarget(ledger,history.state,href(),location.origin) }
export function afterNavigationRender() { if (restoring) restorePosition() }
export function useNavigationRevision() { return useSyncExternalStore(subscribe,snapshot,serverSnapshot) }
export function navigationDisclosure(key: NavigationDisclosureKey) {
  if (!ledger || !NAVIGATION_DISCLOSURES.includes(key)) return undefined
  const entry = currentNavigation(ledger)
  return {entry:entry.id,open:entry.disclosures[key] ?? false}
}
export function saveNavigationDisclosure(entry: string, key: NavigationDisclosureKey, open: boolean) {
  if (!ledger || ledger.current !== entry || !NAVIGATION_DISCLOSURES.includes(key) || typeof open !== 'boolean') return false
  const current = currentNavigation(ledger)
  if (current.disclosures[key] !== open) { current.disclosures[key] = open; persist(); notify() }
  return true
}
export function useNavigationDisclosure(key: NavigationDisclosureKey) {
  const revision = useNavigationRevision()
  const state = revision > 0 ? navigationDisclosure(key) : undefined
  return {value:state?.open,save(open: boolean) { return state ? saveNavigationDisclosure(state.entry,key,open) : false }}
}
export function useNavigationView(key: string, defaultValue: string, ready = true) {
  const revision = useNavigationRevision()
  // Hydrating a streamed boundary must still match its server snapshot, even
  // when the navigation header has already hydrated and installed its ledger.
  const value = ready && revision > 0 && ledger ? currentNavigation(ledger).views[key] : undefined
  useEffect(() => {
    if (ready && ledger && NAVIGATION_VIEWS.some(x => x === key) && !(key in currentNavigation(ledger).views)) {
      currentNavigation(ledger).views[key] = defaultValue; persist(); notify()
    }
  },[key,defaultValue,revision,ready])
  return {value,save(next: string) { if (ledger && next.length <= 2000) { currentNavigation(ledger).views[key] = next; persist(); notify() } }}
}
