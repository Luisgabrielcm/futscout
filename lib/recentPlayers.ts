import { isPlayerSlug } from "./playerSelections"

export const RECENT_PLAYERS_KEY = "futscout:recent-players:v1"
export const RECENT_PLAYERS_LIMIT = 8
export type RecentPlayer = { slug: string; name: string }
type StoragePort = Pick<Storage, "getItem" | "setItem">

export function parseRecentPlayers(raw: unknown): RecentPlayer[] {
  if (typeof raw !== "string" || raw.length > 20_000) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    const players: RecentPlayer[] = []
    for (const item of value.slice(0, 32)) {
      if (!item || !isPlayerSlug(item.slug) || typeof item.name !== "string" ||
          !item.name.trim() || item.name.length > 160 || /[\u0000-\u001f]/.test(item.name) ||
          players.some(({ slug }) => slug === item.slug)) continue
      players.push({ slug: item.slug, name: item.name.trim() })
      if (players.length === RECENT_PLAYERS_LIMIT) break
    }
    return players
  } catch { return [] }
}

// Per-tab session storage only. Blocked storage falls back to memory without
// affecting navigation; there is no server write or economic data snapshot.
export function createRecentPlayersStore(storage: () => StoragePort | undefined) {
  let fallback: string | null = null
  const listeners = new Set<() => void>()
  function getSnapshot() {
    if (fallback !== null) return fallback
    try { return JSON.stringify(parseRecentPlayers(storage()?.getItem(RECENT_PLAYERS_KEY))) }
    catch { return "[]" }
  }
  function write(value: RecentPlayer[]) {
    const next = JSON.stringify(value)
    try {
      const target = storage()
      if (!target) throw new Error("Storage unavailable")
      target.setItem(RECENT_PLAYERS_KEY, next)
      fallback = null
    } catch { fallback = next }
    listeners.forEach((listener) => listener())
  }
  return {
    getSnapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    visit(player: RecentPlayer) {
      const [valid] = parseRecentPlayers(JSON.stringify([player]))
      if (!valid) return
      const current = parseRecentPlayers(getSnapshot())
      if (current[0]?.slug === valid.slug && current[0]?.name === valid.name) return
      write([valid, ...current.filter(({ slug }) => slug !== valid.slug)].slice(0, RECENT_PLAYERS_LIMIT))
    },
    clear() { write([]) },
  }
}
