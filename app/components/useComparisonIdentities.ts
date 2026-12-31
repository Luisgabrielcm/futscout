"use client"

import { useEffect, useState } from 'react'
import type { ComparisonIdentity } from '../../lib/comparisonFlow'
import type { ComparisonContext } from '../../lib/comparisonNavigation'
import type { Locale } from '../../lib/i18n'

const identities = new Map<string, { player: ComparisonIdentity; at: number }>()
const keyFor = (locale: Locale, context: ComparisonContext, slug: string) => `${locale}:${context}:${slug}`
export function rememberComparisonPlayers(players: ComparisonIdentity[], locale: Locale, context: ComparisonContext) {
  for (const player of players) identities.set(keyFor(locale, context, player.slug), { player, at: Date.now() })
  while (identities.size > 128) identities.delete(identities.keys().next().value!)
}

export function useComparisonIdentities(slugs: string[], locale: Locale, context: ComparisonContext, seed: ComparisonIdentity[] = []) {
  const selection = slugs.join(','), requestKey = `${locale}:${context}:${selection}`
  const [result, setResult] = useState<{ key: string; players: ComparisonIdentity[]; error: boolean }>({ key: '', players: [], error: false })
  const seedValue = JSON.stringify(seed)
  useEffect(() => {
    let request: AbortController | undefined
    async function load(useSeed = true) {
      request?.abort()
      const controller = new AbortController(); request = controller
      const initial = JSON.parse(seedValue) as ComparisonIdentity[]
      if (useSeed) rememberComparisonPlayers(initial, locale, context)
      const requested = selection.split(',').filter(Boolean)
      const cached = requested.map(slug => identities.get(keyFor(locale, context, slug)))
      if (cached.every(row => row && Date.now() - row.at < 60000)) {
        setResult({ key: requestKey, players: cached.map(row => row!.player), error: false }); return
      }
      try {
        const query = new URLSearchParams({ players: selection, locale, context })
        const response = await fetch(`/api/comparison/players?${query}`, { signal: controller.signal })
        if (!response.ok) throw Error('COMPARISON_UNAVAILABLE')
        const data = await response.json() as { players: ComparisonIdentity[] }
        if (controller.signal.aborted) return
        const players = data.players.filter(player => requested.includes(player.slug)).slice(0, 2)
        rememberComparisonPlayers(players, locale, context)
        setResult({ key: requestKey, players, error: false })
      } catch {
        if (!controller.signal.aborted) setResult({ key: requestKey, players: [], error: true })
      }
    }
    void load()
    const invalidate = () => { identities.clear(); void load(false) }
    window.addEventListener('futscout:catalog-revision', invalidate)
    return () => { request?.abort(); window.removeEventListener('futscout:catalog-revision', invalidate) }
  }, [selection, requestKey, locale, context, seedValue])
  const available = result.key === requestKey ? result.players : seed
  return { players: slugs.map(slug => available.find(player => player.slug === slug) ?? identities.get(keyFor(locale, context, slug))?.player),
    loading: result.key !== requestKey, error: result.key === requestKey && result.error }
}
