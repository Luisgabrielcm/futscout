'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'

/** Invisible invalidation only; workspace selections remain in their shared stores. */
export default function CatalogRevisionObserver({ revision }: { revision?: string } = {}) {
  const router = useRouter(), pathname = usePathname(), current = useRef(revision), last = useRef(0), enabled=useRef<boolean|null>(null)
  useEffect(() => { if(revision)current.current = revision }, [revision])
  useEffect(() => {
    const controller = new AbortController()
    let pending = false
    async function probe(force = false) {
      if (document.visibilityState !== 'visible' || pending || !force && (enabled.current===false||Date.now()-last.current < 3000)) return
      pending = true; last.current = Date.now()
      try {
        const response = await fetch('/api/catalog/revision',{cache:'no-store',signal:controller.signal})
        if (!response.ok) return
        const body = await response.json()
        if(controller.signal.aborted)return
        if(body.revision===null){enabled.current=false;return}
        if (typeof body.revision === 'string' && /^[a-f0-9]{64}$/.test(body.revision) && body.revision !== current.current) {
          enabled.current=true
          const changed=Boolean(current.current);current.current = body.revision
          if(changed){window.dispatchEvent(new CustomEvent('futscout:catalog-revision',{detail:body.revision}));router.refresh()}
        }
      } catch { /* Retain the current valid page during transient network failure. */ }
      finally { pending = false }
    }
    void probe(true)
    const timer = setInterval(() => { void probe() },60000)
    const wake = () => { void probe() }
    window.addEventListener('focus',wake); document.addEventListener('visibilitychange',wake)
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener('focus',wake); document.removeEventListener('visibilitychange',wake) }
  },[pathname,router])
  return null
}
