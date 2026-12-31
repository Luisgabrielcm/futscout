"use client"

import { useMemo, useSyncExternalStore } from "react"
import { createScoutWorkspace, EMPTY_WORKSPACE, parseWorkspace, WORKSPACE_KEY, type FavoriteList } from "../../lib/scoutWorkspace"
import type { Squad } from "../../lib/squadBuilder"
import { accountScopedStorage,ACCOUNT_SCOPE_EVENT,protectAccountAction,registerAccountExecutor,accountStorageKeyMatches } from '../../lib/accounts/browserBridge'

const localWorkspace = createScoutWorkspace(accountScopedStorage)
function guardedVoid<K extends 'saveList'|'removeList'|'toggleListPlayer'|'createSquad'|'updateSquad'|'removeSquad'|'saveSearch'|'removeSearch'>(method:K,args:Parameters<typeof localWorkspace[K]>) {
  return protectAccountAction(`workspace.${method}`,args,()=>{Reflect.apply(localWorkspace[method],localWorkspace,args);return true},false)
}
export const scoutWorkspace = {...localWorkspace,
  saveList:(...args:Parameters<typeof localWorkspace.saveList>)=>guardedVoid('saveList',args),
  removeList:(...args:Parameters<typeof localWorkspace.removeList>)=>guardedVoid('removeList',args),
  toggleListPlayer:(id:string,slug:string)=>{const list=parseWorkspace(localWorkspace.snapshot()).lists.find(x=>x.id===id),present=!list?.players.includes(slug);return protectAccountAction('workspace.setListPlayer',[id,slug,present],()=>{localWorkspace.setListPlayer(id,slug,present);return true},false)},
  createSquad:(...args:Parameters<typeof localWorkspace.createSquad>)=>guardedVoid('createSquad',args),
  updateSquad:(...args:Parameters<typeof localWorkspace.updateSquad>)=>guardedVoid('updateSquad',args),
  removeSquad:(...args:Parameters<typeof localWorkspace.removeSquad>)=>guardedVoid('removeSquad',args),
  saveSearch:(...args:Parameters<typeof localWorkspace.saveSearch>)=>guardedVoid('saveSearch',args),
  removeSearch:(...args:Parameters<typeof localWorkspace.removeSearch>)=>guardedVoid('removeSearch',args),
  setListPlayer:(...args:Parameters<typeof localWorkspace.setListPlayer>)=>protectAccountAction('workspace.setListPlayer',args,()=>localWorkspace.setListPlayer(...args),{status:'auth_required' as const}),
  createListWithPlayer:(...args:Parameters<typeof localWorkspace.createListWithPlayer>)=>protectAccountAction('workspace.createListWithPlayer',args,()=>localWorkspace.createListWithPlayer(...args),{status:'auth_required' as const}),
  createSquadWithPlayer(id:string,name:string,context:'GAME'|'REAL',slug:string){return protectAccountAction('workspace.createSquadWithPlayer',[id,name,context,slug],()=>{localWorkspace.createSquad(id,name,context);localWorkspace.updateSquad(id,{type:'add',slug});return true},false)},
}
for(const method of ['saveList','removeList','toggleListPlayer','createSquad','updateSquad','removeSquad','saveSearch','removeSearch','setListPlayer','createListWithPlayer','createSquadWithPlayer'] as const)
  registerAccountExecutor(`workspace.${method}`,args=>Reflect.apply(scoutWorkspace[method],scoutWorkspace,args))
let subscribers = 0
function storageChange(event: StorageEvent) {
  if (accountStorageKeyMatches(event.key,WORKSPACE_KEY)) scoutWorkspace.notify()
}
function subscribe(listener: () => void) {
  const unsubscribe = scoutWorkspace.subscribe(listener)
  if (subscribers++ === 0) {window.addEventListener("storage",storageChange);window.addEventListener(ACCOUNT_SCOPE_EVENT,scoutWorkspace.notify)}
  return () => {
    unsubscribe()
    if (--subscribers === 0) {window.removeEventListener("storage",storageChange);window.removeEventListener(ACCOUNT_SCOPE_EVENT,scoutWorkspace.notify)}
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

export function useSquads() {
  const snapshot = useSyncExternalStore(subscribe, scoutWorkspace.squadsSnapshot, serverLists)
  return useMemo(() => JSON.parse(snapshot) as Squad[], [snapshot])
}
