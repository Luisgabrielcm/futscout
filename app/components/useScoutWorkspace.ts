"use client"

import { useMemo, useSyncExternalStore } from "react"
import { createScoutWorkspace, EMPTY_WORKSPACE, parseWorkspace, WORKSPACE_KEY, type FavoriteList } from "../../lib/scoutWorkspace"

export const scoutWorkspace = createScoutWorkspace(() => typeof window === "undefined" ? undefined : window.localStorage)
let subscribers = 0
function storageChange(event: StorageEvent) {
  if (event.key === WORKSPACE_KEY || event.key === null) scoutWorkspace.notify()
}
function subscribe(listener: () => void) {
  const unsubscribe = scoutWorkspace.subscribe(listener)
  if (subscribers++ === 0) window.addEventListener("storage",storageChange)
  return () => {
    unsubscribe()
    if (--subscribers === 0) window.removeEventListener("storage",storageChange)
  }
}
const serverSnapshot = () => EMPTY_WORKSPACE
const serverLists = () => "[]"

export function useScoutWorkspace() {
  const snapshot = useSyncExternalStore(subscribe,scoutWorkspace.snapshot,serverSnapshot)
  return useMemo(() => parseWorkspace(snapshot),[snapshot])
}
export function useFavoriteLists() {
  const snapshot = useSyncExternalStore(subscribe,scoutWorkspace.listsSnapshot,serverLists)
  return useMemo(() => JSON.parse(snapshot) as FavoriteList[],[snapshot])
}
