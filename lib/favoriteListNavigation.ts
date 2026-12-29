import { workspaceId } from "./scoutWorkspace"

/** undefined means ordinary browsing; null is an explicit, invalid destination. */
export type FavoriteListIntent = string | null | undefined

export function favoriteListIntent(value: unknown, context: string = "GAME"): FavoriteListIntent {
  if (value === undefined) return undefined
  return context === "GAME" ? workspaceId(value) ?? null : null
}

export function catalogFavoriteList(value: unknown, context: string = "GAME"): FavoriteListIntent {
  if (typeof value !== "string") return undefined
  const query = new URLSearchParams(value)
  if (!query.has("list")) return undefined
  const compatible = context === "GAME" && query.get("membershipContext") !== "REAL" && query.get("economicContext") !== "REAL"
  return favoriteListIntent(query.getAll("list").length === 1 ? query.get("list") : null, compatible ? "GAME" : "REAL")
}

/** Carry only an ID, never a list name or an arbitrary return URL. */
export function withFavoriteList(query: string, intent: FavoriteListIntent) {
  const params = new URLSearchParams(query)
  params.delete("list")
  if (intent !== undefined) params.set("list", intent ?? "")
  return params.toString()
}
