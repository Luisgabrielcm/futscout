"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { compareHref, type ComparisonContext } from "../../lib/comparisonNavigation"
import type { Locale } from "../../lib/i18n"

export default function ComparisonSelection({ locale, players, explicit, context, catalog }: {
  locale: Locale; players: string[]; explicit: boolean; context: ComparisonContext; catalog: string
}) {
  const router = useRouter()
  const { ready, slugs, replace } = usePlayerSelections("comparison")
  useEffect(() => {
    if (!ready || !explicit) return
    replace(players)
    try { sessionStorage.setItem("futscout:comparison-view:v1", JSON.stringify({ context, catalog })) }
    catch { /* URL state is sufficient when storage is unavailable. */ }
  }, [ready, explicit, players, replace, context, catalog])

  useEffect(() => {
    if (!ready || explicit || !slugs.length) return
    let lastContext = context
    let lastCatalog = catalog
    if (!catalog && context === "GAME") {
      try {
        const previous = JSON.parse(sessionStorage.getItem("futscout:comparison-view:v1") ?? "{}")
        if (previous.context === "REAL") lastContext = "REAL"
        if (typeof previous.catalog === "string") lastCatalog = previous.catalog
      } catch { /* Keep default navigation on malformed or blocked storage. */ }
    }
    router.replace(compareHref(locale, slugs, { context: lastContext, catalog: lastCatalog }))
  }, [ready, explicit, slugs, locale, router, context, catalog])
  return null
}
