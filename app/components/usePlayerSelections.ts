"use client"

import { useMemo, useSyncExternalStore } from "react"
import { COMPARISON_KEY, FAVORITES_KEY, FAVORITES_LIMIT, createPlayerSelectionStore, parseStoredPlayers } from "../../lib/playerSelections"
import { selectComparisonPlayer } from '../../lib/comparisonFlow'
import { accountScopedStorage,ACCOUNT_SCOPE_EVENT,protectAccountAction,registerAccountExecutor,accountsBrowserEnabled,accountStorageKeyMatches } from '../../lib/accounts/browserBridge'

const browserStorage = accountScopedStorage
const DISLIKES_KEY = "futscout:dislikes:v1"
const stores = {
  dislikes: createPlayerSelectionStore(browserStorage, DISLIKES_KEY, FAVORITES_LIMIT),
  favorites: createPlayerSelectionStore(browserStorage, FAVORITES_KEY, FAVORITES_LIMIT),
  comparison: createPlayerSelectionStore(() => typeof window==='undefined'?undefined:window.localStorage, COMPARISON_KEY, 2),
}

export const comparisonActions = {
  select(slug: string, replace?: string) {
    const result = selectComparisonPlayer(parseStoredPlayers(stores.comparison.getSnapshot(), 2), slug, replace)
    return { ...result, persisted: result.status === 'added' || result.status === 'replaced'
      ? stores.comparison.replace(result.slugs) : false }
  },
  remove(slug: string) {
    return stores.comparison.replace(parseStoredPlayers(stores.comparison.getSnapshot(), 2).filter(value => value !== slug))
  },
  clear() { return stores.comparison.replace([]) },
}
const localFavoriteToggle=stores.favorites.toggle,localFavoriteReplace=stores.favorites.replace
const setFavorite=(slug:string,present:boolean)=>{const current=parseStoredPlayers(stores.favorites.getSnapshot());return current.includes(slug)===present?{slugs:current,status:present?'added' as const:'removed' as const,persisted:true}:localFavoriteToggle(slug)}
const favoriteToggle=(slug:string)=>{const present=!parseStoredPlayers(stores.favorites.getSnapshot()).includes(slug);return protectAccountAction('favorites.set',[slug,present],()=>setFavorite(slug,present),{slugs:parseStoredPlayers(stores.favorites.getSnapshot()),status:'auth_required' as const,persisted:false})}
const favoriteReplace=(slugs:unknown)=>protectAccountAction('favorites.replace',[slugs],()=>localFavoriteReplace(slugs),false)
registerAccountExecutor('favorites.set',args=>setFavorite(args[0] as string,args[1]===true))
registerAccountExecutor('favorites.replace',args=>localFavoriteReplace(args[0]))
const subscriberCounts = { dislikes: 0, favorites: 0, comparison: 0 }
const storageHandlers = {
  dislikes: (event: StorageEvent) => {
    if (accountStorageKeyMatches(event.key,DISLIKES_KEY)) stores.dislikes.notify()
  },
  favorites: (event: StorageEvent) => {
    if (accountStorageKeyMatches(event.key,FAVORITES_KEY)) stores.favorites.notify()
  },
  comparison: (event: StorageEvent) => {
    if (event.key === COMPARISON_KEY || event.key === null) stores.comparison.notify()
  },
}

function subscribe(kind: keyof typeof stores, listener: () => void) {
  const unsubscribe = stores[kind].subscribe(listener)
  if (subscriberCounts[kind]++ === 0 && typeof window !== "undefined") {
    window.addEventListener("storage", storageHandlers[kind])
    if(accountsBrowserEnabled()&&kind!=='comparison')window.addEventListener(ACCOUNT_SCOPE_EVENT,stores[kind].notify)
  }
  return () => {
    unsubscribe()
    if (--subscriberCounts[kind] === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", storageHandlers[kind])
      if(accountsBrowserEnabled()&&kind!=='comparison')window.removeEventListener(ACCOUNT_SCOPE_EVENT,stores[kind].notify)
    }
  }
}
const subscriptions = {
  dislikes: (listener: () => void) => subscribe("dislikes", listener),
  favorites: (listener: () => void) => subscribe("favorites", listener),
  comparison: (listener: () => void) => subscribe("comparison", listener),
}
const serverSnapshot = () => "[]"
const clientReady = () => true
const serverReady = () => false
type SelectionKind = keyof typeof stores
const parsed = new Map<SelectionKind, { snapshot: string; slugs: string[] }>()

function selectionSlugs(kind: SelectionKind, snapshot: string) {
  const entry = parsed.get(kind)
  if (entry?.snapshot === snapshot) return entry.slugs
  const slugs = parseStoredPlayers(snapshot, kind === "comparison" ? 2 : FAVORITES_LIMIT)
  parsed.set(kind, { snapshot, slugs })
  return slugs
}

export function usePlayerSelections(kind: SelectionKind) {
  const snapshot = useSyncExternalStore(subscriptions[kind], stores[kind].getSnapshot, serverSnapshot)
  const ready = useSyncExternalStore(subscriptions[kind], clientReady, serverReady)
  const slugs = useMemo(() => selectionSlugs(kind, snapshot).slice(), [snapshot, kind])
  return { slugs, ready, toggle: kind==='favorites'?favoriteToggle:stores[kind].toggle, replace: kind==='favorites'?favoriteReplace:stores[kind].replace }
}

export function usePlayerMarked(kind: SelectionKind, slug: string, enabled = true) {
  const notify = enabled ? subscriptions[kind] : noSubscription
  const marked = useSyncExternalStore(notify, () => enabled && selectionSlugs(kind, stores[kind].getSnapshot()).includes(slug), serverReady)
  const ready = useSyncExternalStore(notify, clientReady, serverReady)
  return { marked, ready, toggle: kind==='favorites'?favoriteToggle:stores[kind].toggle }
}

function noSubscription() { return () => {} }
