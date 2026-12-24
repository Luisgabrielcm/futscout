import type { Locale } from "../../lib/i18n"
import { getContextualSelectedPlayers } from "../../services/playerSelectionService"
import PlayerAlternatives from "./PlayerAlternatives"

export default async function RealPlayerAlternatives({ locale, slug, catalog }: { locale: Locale; slug: string; catalog: string }) {
  const [player] = await getContextualSelectedPlayers([slug], 2, locale, "REAL")
  return player ? <PlayerAlternatives reference={player} locale={locale} context="REAL" catalog={catalog} /> : null
}
