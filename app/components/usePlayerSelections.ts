"use client"

import { useMemo, useSyncExternalStore } from "react"
import { COMPARISON_KEY, FAVORITES_KEY, FAVORITES_LIMIT, createPlayerSelectionStore, parseStoredPlayers } from "../../lib/playerSelections"
import { selectComparisonPlayer } from '../../lib/comparisonFlow'

const browserStorage = () => typeof window === "undefined" ? undefined : window.localStorage
const DISLIKES_KEY = "futscout:dislikes:v1"
const stores = {
  dislikes: createPlayerSelectionStore(browserStorage, DISLIKES_KEY, FAVORITES_LIMIT),
  favorites: createPlayerSelectionStore(browserStorage, FAVORITES_KEY, FAVORITES_LIMIT),
  comparison: createPlayerSelectionStore(browserStorage, COMPARISON_KEY, 2),
}

export const comparisonActions = {
  select(slug: string, replace?: string, insertAt?: 0 | 1) {
    const result = selectComparisonPlayer(parseStoredPlayers(stores.comparison.getSnapshot(), 2), slug, replace, insertAt)
    return { ...result, persisted: result.status === 'added' || result.status === 'replaced'
      ? stores.comparison.replace(result.slugs) : false }
  },
  remove(slug: string) {
    return stores.comparison.replace(parseStoredPlayers(stores.comparison.getSnapshot(), 2).filter(value => value !== slug))
  },
  clear() { return stores.comparison.replace([]) },
}
const subscriberCounts = { dislikes: 0, favorites: 0, comparison: 0 }
const storageHandlers = {
  dislikes: (event: StorageEvent) => {
    if (event.key === DISLIKES_KEY || event.key === null) stores.dislikes.notify()
  },
  favorites: (event: StorageEvent) => {
    if (event.key === FAVORITES_KEY || event.key === null) stores.favorites.notify()
  },
  comparison: (event: StorageEvent) => {
    if (event.key === COMPARISON_KEY || event.key === null) stores.comparison.notify()
  },
}

function subscribe(kind: keyof typeof stores, listener: () => void) {
  const unsubscribe = stores[kind].subscribe(listener)
  if (subscriberCounts[kind]++ === 0 && typeof window !== "undefined") {
    window.addEventListener("storage", storageHandlers[kind])
  }
  return () => {
    unsubscribe()
    if (--subscriberCounts[kind] === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", storageHandlers[kind])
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
  return { slugs, ready, toggle: stores[kind].toggle, replace: stores[kind].replace }
}

export function usePlayerMarked(kind: SelectionKind, slug: string, enabled = true) {
  const notify = enabled ? subscriptions[kind] : noSubscription
  const marked = useSyncExternalStore(notify, () => enabled && selectionSlugs(kind, stores[kind].getSnapshot()).includes(slug), serverReady)
  const ready = useSyncExternalStore(notify, clientReady, serverReady)
  return { marked, ready, toggle: stores[kind].toggle }
}

function noSubscription() { return () => {} }
