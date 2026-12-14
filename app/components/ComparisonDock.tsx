"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { localizedHref, type Locale } from "../../lib/i18n"
import { playersHref } from "../../lib/playerSelections"
import { usePlayerSelections } from "./usePlayerSelections"
import { trackGrowthAction } from "../../lib/growthAnalytics"
import { playerCatalogContext, playerCatalogReturnHref } from "../../lib/connectedNavigation"

export default function ComparisonDock({ locale }: { locale: Locale }) {
  const selection = usePlayerSelections("comparison")
  const pathname = usePathname()
  const search = useSearchParams()
  const catalog = playerCatalogContext(/^\/(pt|en)\/jogadores$/.test(pathname)
    ? search.toString() : search.get("catalog"))
  const href = playersHref("/comparar", selection.slugs) + (catalog ? "&" + new URLSearchParams({ catalog }) : "")
  if (!selection.ready || !selection.slugs.length || pathname.endsWith("/comparar")) return null
  return <aside className="comparisonDock" aria-label={locale === "pt" ? "Jogadores selecionados" : "Selected players"}>
    <strong aria-live="polite">{selection.slugs.length}/2</strong>
    <ul>{selection.slugs.map((slug, index) => <li key={slug}>
      <button type="button" onClick={() => {
        selection.toggle(slug)
        trackGrowthAction("compare_remove")
        requestAnimationFrame(() => (document.querySelector<HTMLElement>(".comparisonDock button, .comparisonDock a") ?? document.getElementById("main-content"))?.focus())
      }} aria-label={locale === "pt" ? `Remover ${slug}` : `Remove ${slug}`}>
        {locale === "pt" ? "Remover" : "Remove"} {index + 1}
      </button>
    </li>)}</ul>
    {selection.slugs.length === 2
      ? <Link prefetch={false} href={localizedHref(locale, href)} data-growth-event="compare_dock_open">
        {locale === "pt" ? "Comparar" : "Compare"}</Link>
      : <Link prefetch={false} href={playerCatalogReturnHref(locale, catalog)}>{locale === "pt" ? "Escolher outro jogador" : "Choose another player"}</Link>}
  </aside>
}
