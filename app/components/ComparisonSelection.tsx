"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { scoutWorkspace } from "./useScoutWorkspace"
import { parseWorkspace, resumeWorkspaceArea } from "../../lib/scoutWorkspace"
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
  }, [ready, explicit, players, replace])

  useEffect(() => {
    if (!ready || explicit || !slugs.length) return
    const state = parseWorkspace(scoutWorkspace.snapshot())
    const resolved = new URLSearchParams(resumeWorkspaceArea(state,"/jogadores").split("?")[1])
    router.replace(compareHref(locale, slugs, { context, catalog: catalog || resolved.toString() }))
  }, [ready, explicit, slugs, locale, router, context, catalog])
  return null
}
