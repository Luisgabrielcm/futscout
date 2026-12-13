import { playerCatalogContext } from "./connectedNavigation"
import { isPlayerSlug, parsePlayersParam } from "./playerSelections"

export const GROWTH_EVENT = "futscout:growth-action"
export const ANALYTICS_PREFERENCE_KEY = "futscout:analytics-consent:v1"
export const GROWTH_ACTIONS = [
  "result_previous", "result_next", "compare_replace", "compare_dock_open",
  "goal_value", "goal_youth", "goal_wage", "goal_role",
  "discovery_value", "discovery_wage", "discovery_role", "explore_club", "explore_squad", "explore_league",
  "discovery_position", "discovery_youth", "discovery_league", "recent_player_open",
  "profile_open", "compare_open", "favorite_add", "favorite_remove", "compare_add", "compare_remove",
] as const
export type GrowthAction = typeof GROWTH_ACTIONS[number]
export type AnalyticsPreference = "unknown" | "granted" | "denied"

export function gaMeasurementId(value: unknown): string | null {
  return typeof value === "string" && /^G-[A-Z0-9]{5,20}$/.test(value) ? value : null
}
export function isGrowthAction(value: unknown): value is GrowthAction {
  return typeof value === "string" && (GROWTH_ACTIONS as readonly string[]).includes(value)
}

// Never send query strings, search terms, selected-player lists or fragments.
// Only real public routes are eligible; admin/API/unknown routes are excluded.
export function growthPage(pathname: string, query = "") {
  const [empty, locale, section, slug, view, ...extra] = pathname.split("/")
  if (empty !== "" || !["pt", "en"].includes(locale) || extra.length) return null
  const directory = ["jogadores", "clubes", "ligas", "selecoes", "selecoes-nacionais"].includes(section)
  if (slug && (!directory || !isPlayerSlug(slug))) return null
  if (view && !(section === "jogadores" && slug && ["vida-real", "historico"].includes(view))) return null
  if (section && !directory && !["comparar", "favoritos"].includes(section)) return null
  const path = pathname.replace(/\/$/, "") || "/"
  const pageType = slug ? `${section}_${view === "vida-real" ? "real" : view === "historico" ? "history" : "profile"}` : section || "home"
  let navigation = ""
  if (section === "jogadores" && !slug) navigation = playerCatalogContext(query)
  if (["comparar", "favoritos"].includes(section)) {
    navigation = parsePlayersParam(new URLSearchParams(query).get("players"), section === "comparar" ? 2 : 24).join(",")
  }
  return { path, locale, pageType, key: `${path}?${navigation}` }
}

type Tag = (...args: unknown[]) => void
export function createGrowthAnalytics(port: { send: Tag; disable: (id: string, disabled: boolean) => void }) {
  let activeId: string | null = null
  let initializedId: string | null = null
  let previousKey = ""
  let previousLocation = ""
  let context: ReturnType<typeof growthPage> = null
  function stop() {
    if (activeId) port.disable(activeId, true)
    activeId = null
    previousKey = ""
    previousLocation = ""
    context = null
  }
  return {
    page(id: string, origin: string, pathname: string, query = "") {
      context = growthPage(pathname, query)
      if (!gaMeasurementId(id) || !context || !/^https?:\/\/[^/]+$/.test(origin)) { stop(); return }
      activeId = id
      port.disable(id, false)
      const location = origin + context.path
      if (initializedId !== id) {
        port.send("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" })
        port.send("consent", "update", { analytics_storage: "granted" })
        port.send("js", new Date())
        initializedId = id
      }
      if (previousKey === context.key) return
      // Update this destination's context too, so subsequent action/engagement
      // events inherit the current sanitized page, rather than the first route.
      port.send("config", id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false,
        cookie_prefix: "futscout", cookie_domain: "none", cookie_expires: 60 * 60 * 24 * 60,
        page_location: location, page_referrer: previousLocation, page_title: context.pageType })
      port.send("event", "page_view", { send_to: id, page_location: location, page_referrer: previousLocation,
        page_title: context.pageType, page_type: context.pageType, language: context.locale })
      previousKey = context.key
      previousLocation = location
    },
    action(value: unknown) {
      if (activeId && context && isGrowthAction(value)) port.send("event", value, {
        send_to: activeId, page_type: context.pageType, language: context.locale,
      })
    },
    stop,
  }
}

// No vendor dependency in player actions. With no configured listener this is
// a local no-op, and no user/player identifiers are included in the payload.
export function trackGrowthAction(action: GrowthAction) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(GROWTH_EVENT, { detail: action }))
}

export function createAnalyticsPreferenceStore(storage: () => Pick<Storage, "getItem" | "setItem"> | undefined) {
  let fallback: AnalyticsPreference | null = null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((listener) => listener())
  return {
    getSnapshot(): AnalyticsPreference {
      if (fallback) return fallback
      try {
        const value = storage()?.getItem(ANALYTICS_PREFERENCE_KEY)
        return value === "granted" || value === "denied" ? value : "unknown"
      } catch { return "unknown" }
    },
    set(value: "granted" | "denied") {
      try {
        const target = storage()
        if (!target) throw new Error("Storage unavailable")
        target.setItem(ANALYTICS_PREFERENCE_KEY, value)
        fallback = null
      } catch { fallback = value }
      notify()
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    notify,
  }
}
