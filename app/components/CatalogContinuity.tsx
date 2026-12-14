"use client"

import { useEffect } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { playerCatalogContext } from "../../lib/connectedNavigation"
import { isPlayerSlug } from "../../lib/playerSelections"

type SavedResult = { query: string; y: number; slug: string; at: number }
const key = "futscout:catalog-return:v1"
let fallback: SavedResult | null = null
export default function CatalogContinuity() {
  const path = usePathname()
  const search = useSearchParams()
  const query = playerCatalogContext(search.toString())
  useEffect(() => {
    if (!/^\/(pt|en)\/jogadores$/.test(path)) return
    let saved = fallback
    try {
      const raw = sessionStorage.getItem(key)
      if (raw && raw.length < 5000) saved = JSON.parse(raw)
    } catch { /* Memory covers blocked storage in the same tab. */ }
    let frame = 0
    let observer: MutationObserver | undefined
    let expiry: number | undefined
    let restoring = true
    function stopRestoring() {
      restoring = false
      cancelAnimationFrame(frame)
      observer?.disconnect()
      if (expiry !== undefined) window.clearTimeout(expiry)
    }
    if (saved && saved.query === query && isPlayerSlug(saved.slug) &&
        Number.isFinite(saved.y) && saved.y >= 0 && saved.y <= 10_000_000 &&
        Date.now() - saved.at < 30 * 60 * 1000 && Date.now() >= saved.at) {
      const slug = saved.slug
      const y = saved.y
      function restore() {
        if (!restoring) return
        const card = document.querySelector<HTMLElement>(`[data-player-slug="${slug}"]`)
        if (card) {
          stopRestoring()
          card.dataset.lastViewed = "true"
          card.setAttribute("aria-label", path.startsWith("/pt") ? "Último perfil consultado" : "Last viewed profile")
          window.scrollTo({ top: y, behavior: "instant" })
        }
      }
      // The layout can hydrate while the catalogue is still showing Suspense's
      // fallback. Wait for streamed cards, without polling or observing forever.
      observer = new MutationObserver(() => {
        if (!restoring) return
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(restore)
      })
      observer.observe(document.getElementById("main-content") ?? document.body, { childList: true, subtree: true })
      expiry = window.setTimeout(stopRestoring, 30_000)
      frame = requestAnimationFrame(restore)
    }
    function remember(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>("a[href]")
      if (!link) return
      const url = new URL(link.href, location.href)
      const match = url.pathname.match(/^\/(pt|en)\/jogadores\/([^/]+)$/)
      if (url.origin !== location.origin || !match || !isPlayerSlug(match[2])) return
      fallback = { query, y: window.scrollY, slug: match[2], at: Date.now() }
      try { sessionStorage.setItem(key, JSON.stringify(fallback)) } catch { /* Retain memory. */ }
    }
    document.addEventListener("click", remember)
    return () => { stopRestoring(); document.removeEventListener("click", remember) }
  }, [path, query])
  return null
}
