import { playerCatalogContext } from "./connectedNavigation"
import { playerCatalogQuery } from "./playerCatalogParams"
import { FAVORITES_LIMIT, normalizePlayerSlugs, parsePlayersParam } from "./playerSelections"
import { parseSquads, SQUAD_LIMIT, squadName, updateSquad, type Squad, type SquadCommand } from "./squadBuilder"

export type ScoutContext = "GAME" | "REAL"
export type WorkspaceArea = "/jogadores" | "/clubes" | "/ligas" | "/selecoes" | "/selecoes-nacionais" | "/confederacoes" | "/favoritos" | "/comparar" | "/elencos"
export type SavedSearch = { id: string; name: string; query: string }
export type FavoriteList = { id: string; name: string; players: string[] }
export type WorkspaceVisit = { href: string; at: number }
type Workspace = {
  context: ScoutContext
  searches: SavedSearch[]
  lists: FavoriteList[]
  squads: Squad[]
  history: WorkspaceVisit[]
  resume: Record<string, string>
}

export const WORKSPACE_KEY = "futscout:workspace:v2"
export const LEGACY_WORKSPACE_KEY = "futscout:workspace:v1"
export const WORKSPACE_LIMIT = 16
const MAX_HISTORY = 40
const MAX_AGE = 90 * 24 * 60 * 60 * 1000
const areas: readonly WorkspaceArea[] = ["/jogadores", "/clubes", "/ligas", "/selecoes", "/selecoes-nacionais", "/confederacoes", "/favoritos", "/comparar", "/elencos"]
const empty: Workspace = { context: "GAME", searches: [], lists: [], squads: [], history: [], resume: {} }
export const EMPTY_WORKSPACE = JSON.stringify(empty)
const idPattern = /^[a-z0-9-]{1,72}$/

export function workspaceId(value: unknown): string | undefined {
  return typeof value === "string" && idPattern.test(value) ? value : undefined
}

function label(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 64) : ""
}

export function savedSearchQuery(value: unknown) {
  const params = new URLSearchParams(playerCatalogContext(value))
  params.delete("page")
  if (!params.has("membershipContext")) params.set("membershipContext", params.get("economicContext") === "REAL" ? "REAL" : "GAME")
  return playerCatalogQuery(Object.fromEntries(params))
}

function routeContext(path: string, query: URLSearchParams): ScoutContext | undefined {
  if (path === "/confederacoes" || path.startsWith("/confederacoes/")) return "GAME"
  if (path.endsWith("/vida-real")) return "REAL"
  if (/^\/jogadores\/[^/]+$/.test(path)) return "GAME"
  const context = query.get("membershipContext") ?? query.get("context") ?? query.get("economicContext")
  if (context === "GAME" || context === "REAL") return context
  if (path === "/comparar" || path === "/favoritos" || path === "/historico" || path === "/elencos") return undefined
  return "GAME"
}

export function workspaceRoute(input: string) {
  if (input.length > 6000 || !input.startsWith("/") || input.startsWith("//") || /[\\\u0000-\u001f]/.test(input)) return null
  const [pathname, search = ""] = input.split("?", 2)
  const path = pathname.replace(/^\/(pt|en)(?=\/|$)/, "") || "/"
  const [section, slug, view, extra] = path.slice(1).split("/")
  const area = "/" + section
  if ((!areas.some(option => option === area) && area !== "/comparar") ||
      (slug && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 160)) ||
      (view && !(area === "/jogadores" && view === "vida-real" || area === "/confederacoes" && /^\d{1,12}$/.test(view))) || extra ||
      (slug && (area === "/favoritos" || area === "/comparar" || area === "/elencos"))) return null

  const incoming = new URLSearchParams(search)
  const context = routeContext(path, incoming)
  const filters = new URLSearchParams(area === "/jogadores" || area === "/clubes" || area === "/ligas" || area === "/selecoes" || area === "/confederacoes"
    ? playerCatalogContext(search) : "")
  if (area === "/confederacoes") { filters.set("membershipContext", "GAME"); filters.set("economicContext", "GAME") }
  if (!slug && ["/favoritos", "/comparar", "/elencos"].includes(area) && context) filters.set("context", context)
  if (area === "/elencos") {
    const squad = workspaceId(incoming.get("squad"))
    if (squad) filters.set("squad", squad)
    const players = parsePlayersParam(incoming.get("players"), FAVORITES_LIMIT)
    if (players.length) filters.set("players", players.join(","))
    const q = incoming.get("q")?.trim().slice(0, 120)
    if (q) filters.set("q", q)
  }
  if (area === "/comparar") {
    const season=incoming.get("statSeason"),mode=incoming.get("statMode")
    if(season&&/^[12]\d{3}:(CROSS_YEAR|SOURCE_YEAR)$/.test(season))filters.set("statSeason",season)
    if(mode==="total"||mode==="per90")filters.set("statMode",mode)
    for(const key of ["statA","statB"] as const){const value=incoming.get(key);if(value&&/^[a-zA-Z0-9:._-]{1,320}$/.test(value))filters.set(key,value)}
    const players = parsePlayersParam(incoming.get("players"))
    if (incoming.has("players")) filters.set("players", players.join(","))
    if (players.length === 1 && incoming.get('selectionSlot') === '1') filters.set('selectionSlot', '1')
    if (incoming.get("slot") === "1") filters.set("slot", "1")
    const alternatives = incoming.get("alternatives")
    if (["cheaper", "younger", "potential", "free"].some(mode => mode === alternatives)) filters.set("alternatives", alternatives!)
    const q = incoming.get("q")?.slice(0, 120)
    if (q) filters.set("q", q)
  }
  if (area === "/favoritos") {
    const list = workspaceId(incoming.get("list"))
    if (list) filters.set("list", list)
  }
  const catalog = playerCatalogContext(incoming.get("catalog"))
  if (catalog && (area === "/comparar" || area === "/jogadores" && slug || area === "/favoritos")) filters.set("catalog", catalog)
  if (["/clubes","/ligas"].includes(area) && incoming.get("sort") === "best") filters.set("sort","best")
  const tab = incoming.get("tab")
  if (area === "/clubes" && ["overview", "squad", "standings", "fixtures"].some(item => item === tab)) filters.set("tab", tab!)
  const squad = incoming.get("squad")
  if (area === "/selecoes" && squad && /^(real|\d{1,12})$/.test(squad)) filters.set("squad", squad)
  if (area === "/selecoes-nacionais" && context) filters.set("membershipContext", context)
  const clubPage = incoming.get("clubsPage")
  if (area === "/ligas" && clubPage && /^[1-9]\d{0,4}$/.test(clubPage)) filters.set("clubsPage", clubPage)
  const query = filters.toString()
  return { href: path + (query ? "?" + query : ""), path, area, context, root: !slug }
}

export function parseWorkspace(raw: unknown, now = Date.now()): Workspace {
  if (typeof raw !== "string" || raw.length > 2_000_000) return empty
  try {
    const value = JSON.parse(raw)
    if (!value || typeof value !== "object") return empty
    const entries = (data: unknown) => Array.isArray(data) ? data.slice(0, 64).filter(item => item && typeof item === "object") : []
    const searches = new Map<string,SavedSearch>()
    const lists = new Map<string,FavoriteList>()
    const history = new Map<string,WorkspaceVisit>()
    for (const item of entries(value.searches)) {
      const id = workspaceId(item.id), name = label(item.name)
      if (id && name && typeof item.query === "string" && !searches.has(id)) searches.set(id,{id,name,query:savedSearchQuery(item.query)})
    }
    for (const item of entries(value.lists)) {
      const id = workspaceId(item.id), name = label(item.name)
      if (id && name && !lists.has(id)) lists.set(id,{id,name,players:normalizePlayerSlugs(item.players, FAVORITES_LIMIT)})
    }
    for (const item of entries(value.history)) {
      const route = typeof item.href === "string" ? workspaceRoute(item.href) : null
      if (route && Number.isSafeInteger(item.at) && item.at >= now - MAX_AGE && item.at <= now + 60_000 && !history.has(route.href))
        history.set(route.href,{href:route.href,at:item.at})
    }
    const resume: Workspace["resume"] = {}
    for (const context of ["GAME","REAL"] as const) for (const area of areas) {
      const key = context + area, item = value.resume?.[key]
      const route = typeof item === "string" ? workspaceRoute(item) : null
      if (route && (route.root || route.area === "/confederacoes") && route.area === area && route.context === context) resume[key] = route.href
    }
    return { context:value.context === "REAL" ? "REAL" : "GAME", squads: parseSquads(value.squads), searches:[...searches.values()].slice(0,WORKSPACE_LIMIT),
      lists:[...lists.values()].slice(0,WORKSPACE_LIMIT), history:[...history.values()].slice(0,MAX_HISTORY), resume }
  } catch { return empty }
}

export function resumeWorkspaceArea(state: Workspace, area: WorkspaceArea) {
  const context = area === "/elencos" || area === "/confederacoes" ? "GAME" : state.context
  const stored = state.resume[context + area]
  return stored ?? ((["/favoritos","/comparar","/elencos"].includes(area) ? area + "?context=" : area + "?membershipContext=") + context)
}

type StoragePort = Pick<Storage, "getItem" | "setItem">
export function createScoutWorkspace(storage: () => StoragePort | undefined, clock = Date.now) {
  let fallback: string | undefined
  let previous: string | null | undefined
  let snapshot = EMPTY_WORKSPACE
  let listsSnapshot = "[]"
  let squadsSnapshot = "[]"
  const listeners = new Set<() => void>()
  function refresh() {
    let raw = fallback
    if (raw === undefined) try {
      const target = storage()
      raw = target?.getItem(WORKSPACE_KEY) ?? target?.getItem(LEGACY_WORKSPACE_KEY) ?? undefined
    } catch { /* local fallback */ }
    if (raw === previous) return
    previous = raw
    const state = parseWorkspace(raw, clock())
    snapshot = JSON.stringify(state)
    listsSnapshot = JSON.stringify(state.lists)
    squadsSnapshot = JSON.stringify(state.squads)
  }
  function write(state: Workspace, persistentOnly = false) {
    const data = JSON.stringify(state)
    if (data === snapshot) return fallback === undefined
    try {
      const target = storage()
      if (!target) throw Error("STORAGE_UNAVAILABLE")
      target.setItem(WORKSPACE_KEY, data)
      fallback = undefined
    } catch {
      if (persistentOnly) return false
      fallback = data
    }
    refresh()
    listeners.forEach(notify => notify())
    return fallback === undefined
  }
  function change(action: (state: Workspace) => Workspace) {
    refresh()
    write(action(parseWorkspace(snapshot, clock())))
  }
  return {
    snapshot: () => { refresh(); return snapshot },
    listsSnapshot: () => { refresh(); return listsSnapshot },
    squadsSnapshot: () => { refresh(); return squadsSnapshot },
    isPersistent: () => fallback === undefined,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    notify() { refresh(); listeners.forEach(listener => listener()) },
    createSquad(id: string, name: string, context: ScoutContext, source?: Squad) {
      if (!workspaceId(id) || !squadName(name)) return
      change(state => {
        if (state.squads.length >= SQUAD_LIMIT || state.squads.some(squad => squad.id === id)) return state
        const [squad] = parseSquads([{ ...(source ?? { formation: "4-3-3", players: [], lineup: {} }), id, name, context }])
        return squad ? { ...state, squads: [...state.squads, squad] } : state
      })
    },
    updateSquad(id: string, command: SquadCommand) {
      change(state => ({ ...state, squads: state.squads.map(squad => squad.id === id ? updateSquad(squad, command) : squad) }))
    },
    removeSquad(id: string) { change(state => ({ ...state, squads: state.squads.filter(squad => squad.id !== id) })) },
    visit(href: string) {
      const route = workspaceRoute(href)
      if (!route) return
      change(state => {
        const context = route.context ?? state.context
        // The favorites projection uses internal URL identifiers; record the list once.
        const entry = new URL(route.href,"https://futscout.invalid")
        if ((route.area === "/comparar" || route.area === "/favoritos") && !entry.searchParams.has("context")) entry.searchParams.set("context",context)
        const url = entry.pathname + entry.search
        const resume = (route.root || route.area === "/confederacoes") && areas.some(area => area === route.area) ? { ...state.resume, [context + route.area]:url } : state.resume
        if (state.history[0]?.href === url) return { ...state, context, resume }
        return { ...state, context, resume, history:[{ href:url,at:clock() },...state.history.filter(item => item.href !== url)].slice(0,MAX_HISTORY) }
      })
    },
    clearHistory() { change(state => ({ ...state, history:[] })) },
    saveSearch(id: string, name: string, query: string) {
      if (!workspaceId(id) || !label(name)) return
      const canonical = savedSearchQuery(query)
      change(state => {
        const existing = state.searches.find(item => item.query === canonical)
        return { ...state, searches: existing ? state.searches.map(item => item.id === existing.id ? { ...item,name:label(name) } : item) :
          state.searches.length < WORKSPACE_LIMIT ? [{ id, name:label(name), query:canonical },...state.searches] : state.searches }
      })
    },
    removeSearch(id: string) { change(state => ({ ...state, searches:state.searches.filter(item => item.id !== id) })) },
    saveList(id: string, name: string) {
      if (!workspaceId(id) || !label(name)) return
      change(state => {
        const current = state.lists.find(item => item.id === id)
        return { ...state, lists:current ? state.lists.map(item => item.id === id ? { ...item, name:label(name) } : item) :
          state.lists.length < WORKSPACE_LIMIT ? [...state.lists,{ id,name:label(name),players:[] }] : state.lists }
      })
    },
    createListWithPlayer(id: string, name: string, slug: string) {
      const safeName = label(name)
      if (!workspaceId(id) || !safeName || normalizePlayerSlugs([slug], 1)[0] !== slug) return { status: "invalid" as const }
      refresh()
      const state = parseWorkspace(snapshot, clock())
      if (state.lists.length >= WORKSPACE_LIMIT) return { status: "full" as const }
      if (state.lists.some(item => item.id === id)) return { status: "exists" as const }
      const next = { ...state, lists: [...state.lists, { id, name: safeName, players: [slug] }] }
      return { status: write(next, true) ? "created" as const : "error" as const }
    },
    removeList(id: string) { change(state => ({ ...state, lists:state.lists.filter(item => item.id !== id) })) },
    setListPlayer(id: string, slug: string, present: boolean) {
      if (!workspaceId(id) || normalizePlayerSlugs([slug], 1)[0] !== slug) return { status: "invalid" as const }
      refresh()
      const state = parseWorkspace(snapshot, clock()), list = state.lists.find(item => item.id === id)
      if (!list) return { status: "missing" as const }
      const saved = list.players.includes(slug)
      if (saved === present) return { status: "unchanged" as const }
      if (present && list.players.length >= FAVORITES_LIMIT) return { status: "full" as const }
      const next = { ...state, lists: state.lists.map(item => item.id !== id ? item : {
        ...item, players: present ? [...item.players, slug] : item.players.filter(player => player !== slug),
      }) }
      if (!write(next, true)) return { status: "error" as const }
      return { status: present ? "added" as const : "removed" as const }
    },
    toggleListPlayer(id: string, slug: string) {
      change(state => ({ ...state, lists:state.lists.map(item => item.id !== id ? item : {
        ...item, players:item.players.includes(slug) ? item.players.filter(player => player !== slug)
          : normalizePlayerSlugs([...item.players,slug], FAVORITES_LIMIT),
      }) }))
    },
  }
}
