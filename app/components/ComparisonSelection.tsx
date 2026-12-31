"use client"

import { useEffect, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { scoutWorkspace } from "./useScoutWorkspace"
import { parseWorkspace, resumeWorkspaceArea } from "../../lib/scoutWorkspace"
import { ALTERNATIVE_MODES, compareHref, type ComparisonContext } from "../../lib/comparisonNavigation"
import type { Locale } from "../../lib/i18n"

export default function ComparisonSelection({ locale, players, explicit, context, catalog, selectionSlot = 0 }: {
  locale: Locale; players: string[]; explicit: boolean; context: ComparisonContext; catalog: string; selectionSlot?: 0 | 1
}) {
  const router = useRouter()
  const params = useSearchParams()
  const { ready, slugs, replace } = usePlayerSelections("comparison")
  const supplied = players.join(','), selected = slugs.join(',')
  const source = `${explicit}:${context}:${supplied}`, previousSource = useRef(''), navigating = useRef('')
  const query = params.toString()
  useEffect(() => {
    if (!ready) return
    // An arriving/shared/back URL takes precedence once. Subsequent shared-store
    // changes (including actions inside the results or another tab) update it.
    if (previousSource.current !== source) {
      previousSource.current = source; navigating.current = ''
      if (explicit) { replace(supplied.split(',').filter(Boolean)); return }
    }
    if (explicit ? selected === supplied : !selected) return
    const state = parseWorkspace(scoutWorkspace.snapshot())
    const resolved = new URLSearchParams(resumeWorkspaceArea(state,"/jogadores").split("?")[1])
    const current = new URLSearchParams(query)
    const href = compareHref(locale, selected.split(',').filter(Boolean), {
      context, catalog: catalog || (!explicit ? resolved.toString() : ''),
      selectionSlot, slot: current.get('slot') === '1' ? 1 : 0,
      alternatives: ALTERNATIVE_MODES.find(value => value === current.get('alternatives')),
      statSeason: current.get('statSeason') ?? undefined, statA: current.get('statA') ?? undefined,
      statB: current.get('statB') ?? undefined, statMode: current.get('statMode') ?? undefined,
    })
    if (navigating.current === href) return
    navigating.current = href
    router.replace(href, { scroll: false })
  }, [ready, source, supplied, selected, explicit, replace, locale, router, context, catalog, query, selectionSlot])
  return null
}
