"use client"

import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}
const client = () => true
const server = () => false

/** JS-only actions must not accept clicks before their handlers are bound. */
export function useHydrationReady() {
  return useSyncExternalStore(subscribe, client, server)
}
