'use client'

import { useState, type ReactNode } from 'react'
import { useNavigationDisclosure } from './internalNavigationStore'
import type { NavigationDisclosureKey } from '../../lib/internalNavigation'

/** Only the user's synchronous summary activation writes the current history entry.
 * Native async toggle events (including hydration/route removal) never write a later entry. */
export default function NavigationDisclosure({ stateKey, summary, children, className }: {
  stateKey: NavigationDisclosureKey; summary: ReactNode; children: ReactNode; className?: string
}) {
  const saved = useNavigationDisclosure(stateKey), [localOpen,setLocalOpen] = useState(false)
  const open = saved.value ?? localOpen
  return <details className={className} open={open}>
    <summary onClick={event => { event.preventDefault(); const next = !open; setLocalOpen(next); saved.save(next) }}>{summary}</summary>
    {children}
  </details>
}
