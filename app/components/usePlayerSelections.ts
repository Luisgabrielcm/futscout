"use client"

import { useMemo, useSyncExternalStore } from "react"
import { COMPARISON_KEY, FAVORITES_KEY, FAVORITES_LIMIT, createPlayerSelectionStore, parseStoredPlayers } from "../../lib/playerSelections"

const browserStorage = () => typeof window === "undefined" ? undefined : window.localStorage
const DISLIKES_KEY = "futscout:dislikes:v1"
const stores = {
  dislikes: createPlayerSelectionStore(browserStorage, DISLIKES_KEY, FAVORITES_LIMIT),
  favorites: createPlayerSelectionStore(browserStorage, FAVORITES_KEY, FAVORITES_LIMIT),
  comparison: createPlayerSelectionStore(browserStorage, COMPARISON_KEY, 2),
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

export function usePlayerSelections(kind: keyof typeof stores) {
  const snapshot = useSyncExternalStore(subscriptions[kind], stores[kind].getSnapshot, serverSnapshot)
  const ready = useSyncExternalStore(subscriptions[kind], clientReady, serverReady)
  const slugs = useMemo(() => parseStoredPlayers(snapshot, kind === "comparison" ? 2 : FAVORITES_LIMIT), [snapshot, kind])
  return { slugs, ready, toggle: stores[kind].toggle, replace: stores[kind].replace }
}
