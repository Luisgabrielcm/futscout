"use client"
import { useRouter } from "next/navigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { trackGrowthAction } from "../../lib/growthAnalytics"
import type { Locale } from "../../lib/i18n"
import type { PlayerPosition } from "../../types/player"

export default function ReplaceComparison({ otherSlug, name, position, locale }: {
  otherSlug: string; name: string; position: PlayerPosition; locale: Locale
}) {
  const selection = usePlayerSelections("comparison")
  const router = useRouter()
  return <button type="button" disabled={!selection.ready} onClick={() => {
    for (const selected of selection.slugs) if (selected !== otherSlug) selection.toggle(selected)
    if (!selection.slugs.includes(otherSlug)) selection.toggle(otherSlug)
    trackGrowthAction("compare_replace")
    router.push(relatedPlayersHref(locale, { position }))
  }}>{locale === "pt" ? `Substituir ${name}` : `Replace ${name}`}</button>
}
