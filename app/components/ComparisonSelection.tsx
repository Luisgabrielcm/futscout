"use client"

import { t, localizedHref, type LocaleProps } from "../../lib/i18n"


import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { usePlayerSelections } from "./usePlayerSelections"
import { parsePlayersParam, playersHref } from "../../lib/playerSelections"
import { trackGrowthAction } from "../../lib/growthAnalytics"
import { playerCatalogContext } from "../../lib/connectedNavigation"

export default function ComparisonSelection({ locale = "pt" }: LocaleProps = {}) {
  const selection = usePlayerSelections("comparison")
  const router = useRouter()
  const search = useSearchParams()
  const requested = parsePlayersParam(search.get("players"))
  const slugs = requested.length ? requested : selection.slugs
  const { ready, toggle } = selection
  function remove(slug: string) {
    trackGrowthAction("compare_remove")
    const remaining = slugs.filter(candidate => candidate !== slug)
    for (const selected of selection.slugs) if (!remaining.includes(selected)) toggle(selected)
    for (const selected of remaining) if (!selection.slugs.includes(selected)) toggle(selected)
    const catalog = playerCatalogContext(search.get("catalog"))
    const target = playersHref("/comparar", remaining)
    router.replace(localizedHref(locale, target + (catalog ? `${remaining.length ? "&" : "?"}${new URLSearchParams({ catalog })}` : "")))
  }
  if (!ready || !slugs.length) return null
  return <aside className="comparisonSelection" aria-label={t(locale, "Seleção local de comparação")}>
    <strong>{t(locale, "Seleção local (")}{slugs.length}/2)</strong>
    {slugs.map((slug, index) => <button type="button" key={slug} onClick={() => remove(slug)}
      aria-label={t(locale, "removeSelection", { name: slug })} title={slug}>{t(locale, "Remover jogador")}{" "}{index + 1}</button>)}
    <Link href={localizedHref(locale, playersHref("/comparar", slugs))}>{slugs.length === 2 ? t(locale, "Comparar agora") : t(locale, "Ver seleção")}</Link>
    <Link href={localizedHref(locale, "/jogadores")}>{t(locale, "Escolher jogadores")}</Link>
  </aside>
}
