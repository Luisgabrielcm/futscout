"use client"

import { useEffect, useState } from "react"
import type { SquadMember } from "../../lib/squadPlanning"
import type { ScoutContext } from "../../lib/scoutWorkspace"
import type { Locale } from "../../lib/i18n"

export function useSquadMembers(slugs: readonly string[], context: ScoutContext, locale: Locale, initial: SquadMember[], requested: readonly string[]) {
  const key = JSON.stringify({ players: slugs, context, locale })
  const initialKey = JSON.stringify({ players: requested, context, locale })
  const [state, setState] = useState({ key: initialKey, context, players: initial, error: false })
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
        if (!controller.signal.aborted) setState({ key, context, players: data.players, error: false })
      })
      .catch(() => {
        if (!controller.signal.aborted) setState(previous => ({ key, context, players: previous.context === context ? previous.players : [], error: true }))
      })
    return () => controller.abort()
  }, [key, context, retry, empty])
  return { players: empty || state.context !== context ? [] : state.players,
    loading: !empty && state.key !== key, error: !empty && state.key === key && state.error, retry: () => setRetry(value => value + 1) }
}
