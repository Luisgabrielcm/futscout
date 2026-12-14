import Link from "next/link"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { getCatalogNeighbours } from "../../services/catalogNeighbours"
import type { Locale } from "../../lib/i18n"

export default async function CatalogNeighbours({ slug, context, locale }: {
  slug: string; context: string; locale: Locale
}) {
  const result = await getCatalogNeighbours(slug, context, locale).catch(() => null)
  if (!result) return null
  return <nav className="sessionNeighbours" aria-label={locale === "pt" ? "Resultados da pesquisa" : "Search results"}>
    {result.previous && <Link href={playerProfileHref(locale, result.previous.slug, result.previous.context)}
      data-growth-event="result_previous" prefetch={false}>{locale === "pt" ? "← Anterior" : "← Previous"}</Link>}
    {result.next && <Link href={playerProfileHref(locale, result.next.slug, result.next.context)}
      data-growth-event="result_next" prefetch={false}>{locale === "pt" ? "Próximo →" : "Next →"}</Link>}
  </nav>
}
