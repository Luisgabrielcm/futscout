"use client"

import Link from "next/link"
import { useEffect, useMemo, useSyncExternalStore } from "react"
import type { Locale } from "../../lib/i18n"
import { discoveryText } from "../../lib/i18n/playerDiscovery"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { createRecentPlayersStore, parseRecentPlayers, type RecentPlayer } from "../../lib/recentPlayers"

const store = createRecentPlayersStore(() => typeof window === "undefined" ? undefined : window.sessionStorage)
const serverSnapshot = () => "[]"

export default function RecentPlayers({ locale, current }: { locale: Locale; current?: RecentPlayer }) {
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, serverSnapshot)
  const slug = current?.slug
  const name = current?.name
  useEffect(() => { if (slug && name) store.visit({ slug, name }) }, [slug, name])
  const players = useMemo(() => parseRecentPlayers(snapshot).filter((player) => player.slug !== slug), [snapshot, slug])
  if (!players.length) return null
  return <section className="recentPlayers" aria-labelledby="recent-players-title">
    <div className="recentPlayersHeading">
      <h2 id="recent-players-title">{discoveryText(locale, "recent")}</h2>
      <button type="button" data-ui-variant="danger" onClick={store.clear}>{discoveryText(locale, "clear")}</button>
    </div>
    <p>{discoveryText(locale, "recentHint")}</p>
    <ul>{players.map((player) => <li key={player.slug}>
      <Link href={playerProfileHref(locale, player.slug)} data-growth-event="recent_player_open">{player.name}</Link>
    </li>)}</ul>
  </section>
}
