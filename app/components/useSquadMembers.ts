"use client"

import { useEffect, useState } from "react"
import type { SquadMember } from "../../lib/squadPlanning"
import type { ScoutContext } from "../../lib/scoutWorkspace"
import type { Locale } from "../../lib/i18n"

export function useSquadMembers(slugs: readonly string[], context: ScoutContext, locale: Locale, initial: SquadMember[], requested: readonly string[], lineupVersion?: string) {
  const key = JSON.stringify({ players: slugs, context, locale, ...(lineupVersion ? { lineupVersion } : {}) })
  const initialKey = JSON.stringify({ players: requested, context, locale })
  const [state, setState] = useState({ key: initialKey, context, locale, players: initial, error: false, revision: -1 })
  const [retry, setRetry] = useState(0)
  const empty = slugs.length === 0
  useEffect(() => {
    if (empty) return
    const refresh = () => setRetry(value => value + 1)
    window.addEventListener("focus", refresh)
    return () => window.removeEventListener("focus", refresh)
  }, [empty])
  useEffect(() => {
    if (empty) return
    const controller = new AbortController()
    fetch("/api/squads/players", { method: "POST", headers: { "Content-Type": "application/json" }, body: key,
      signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw Error("SQUAD_READ_FAILED")
        const data = await response.json()
        if (!Array.isArray(data.players)) throw Error("SQUAD_READ_INVALID")
        if (!controller.signal.aborted) setState({ key, context, locale, players: data.players, error: false, revision: retry })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState(previous => ({ key, context, locale,
          players: previous.context === context && previous.locale === locale ? previous.players : [], error: true, revision: retry }))
      })
    return () => controller.abort()
  }, [key, context, locale, retry, empty])
  const settled = state.key === key && state.revision === retry
  return { players: empty || state.context !== context || state.locale !== locale ? [] : state.players.filter(player => slugs.includes(player.slug)),
    loading: !empty && !settled, error: !empty && settled && state.error, retry: () => setRetry(value => value + 1) }
}
