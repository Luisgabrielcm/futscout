"use client"

import { usePathname, useSearchParams } from "next/navigation"
import type { Locale } from "../../lib/i18n"
import { SQUAD_LIMIT, SQUAD_PLAYER_LIMIT } from "../../lib/squadBuilder"
import { scoutWorkspace, useSquads } from "./useScoutWorkspace"

export default function PlayerSquads({ locale, slug, name }: { locale: Locale; slug: string; name: string }) {
  const allSquads = useSquads()
  const pathname = usePathname()
  const params = useSearchParams()
  const explicit = params.get("membershipContext") ?? params.get("context")
  const context = pathname.endsWith("/vida-real") || explicit === "REAL" ? "REAL" :
    "GAME"
  const squads = allSquads.filter(squad => squad.context === context)
  const en = locale === "en"
  return <details className="scoutDisclosure playerFavoriteLists">
    <summary aria-label={(en ? "Squads for " : "Elencos de ") + name}>{en ? "Squads" : "Elencos"}</summary>
    <ul className="scoutItems">{squads.map(squad => {
      const saved = squad.players.includes(slug)
      return <li key={squad.id}><button type="button" data-ui-variant={saved ? "danger" : "primary"} aria-pressed={saved} disabled={!saved && squad.players.length >= SQUAD_PLAYER_LIMIT}
        onClick={() => scoutWorkspace.updateSquad(squad.id, { type: saved ? "remove" : "add", slug })}>{squad.name}</button></li>
    })}</ul>
    {allSquads.length < SQUAD_LIMIT && <button type="button" data-ui-variant="primary" onClick={() => {
      const id = crypto.randomUUID()
      scoutWorkspace.createSquad(id, en ? "My squad" : "Meu elenco", context)
      scoutWorkspace.updateSquad(id, { type: "add", slug })
    }}>{en ? "New squad" : "Novo elenco"}</button>}
  </details>
}
