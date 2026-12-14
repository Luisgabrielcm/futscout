"use client"
import { useRouter } from "next/navigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { trackGrowthAction } from "../../lib/growthAnalytics"
import type { Locale } from "../../lib/i18n"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"

export default function ReplaceComparison({ otherSlug, name, position, locale }: {
  otherSlug: string; name: string; position: string; locale: Locale
}) {
  const selection = usePlayerSelections("comparison")
  const router = useRouter()
  return <button type="button" disabled={!selection.ready} onClick={() => {
    for (const selected of selection.slugs) if (selected !== otherSlug) selection.toggle(selected)
    if (!selection.slugs.includes(otherSlug)) selection.toggle(otherSlug)
    trackGrowthAction("compare_replace")
    router.push(relatedPlayersHref(locale, { position: parsePlayerCatalogParams({ position }).position }))
  }}>{locale === "pt" ? `Substituir ${name}` : `Replace ${name}`}</button>
}
