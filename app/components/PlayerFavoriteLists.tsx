"use client"

import { FAVORITES_LIMIT } from "../../lib/playerSelections"
import type { Locale } from "../../lib/i18n"
import { scoutWorkspace, useFavoriteLists } from "./useScoutWorkspace"

export default function PlayerFavoriteLists({ locale, slug, name }: { locale: Locale; slug: string; name: string }) {
  const lists = useFavoriteLists()
  if (!lists.length) return null
  const en = locale === "en"
  return <details className="scoutDisclosure playerFavoriteLists">
    <summary aria-label={(en ? "Lists for " : "Listas de ") + name}>{en ? "Lists" : "Listas"}</summary>
    <ul className="scoutItems">{lists.map(list => {
      const saved = list.players.includes(slug)
      return <li key={list.id}><button type="button" data-ui-variant={saved ? "danger" : "primary"} aria-pressed={saved}
        disabled={!saved && list.players.length >= FAVORITES_LIMIT}
        onClick={() => scoutWorkspace.toggleListPlayer(list.id,slug)}>{list.name}</button></li>
    })}</ul>
  </details>
}
