import Link from "next/link"
import { localizedHref, type Locale } from "../../lib/i18n"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { playerExperienceText } from "../../lib/i18n/playerExperience"

export default function PlayerExperienceNav({ locale, slug, active, catalogContext }: {
  locale: Locale
  slug: string
  catalogContext?: string
  active: "ea" | "real" | "history"
}) {
  return <nav className="playerExperienceNav" aria-label={playerExperienceText(locale, "navigation")}>
    <Link href={playerProfileHref(locale, slug, catalogContext)} aria-current={active === "ea" ? "page" : undefined}>EA SPORTS FC</Link>
    <Link href={playerProfileHref(locale, slug, catalogContext, "real")} aria-current={active === "real" ? "page" : undefined}>
      {playerExperienceText(locale, "realLife")}
    </Link>
    <Link href={localizedHref(locale, `/jogadores/${encodeURIComponent(slug)}/historico`)} aria-current={active === "history" ? "page" : undefined}>{locale === "pt" ? "HISTÓRICO GAME" : "GAME HISTORY"}</Link>
  </nav>
}
