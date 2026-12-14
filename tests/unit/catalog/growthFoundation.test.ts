import assert from "node:assert/strict"
import test from "node:test"
import { renderToStaticMarkup } from "react-dom/server"
import { createElement } from "react"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { createRecentPlayersStore, parseRecentPlayers, RECENT_PLAYERS_LIMIT } from "../../../lib/recentPlayers"
import { ANALYTICS_PREFERENCE_KEY, createAnalyticsPreferenceStore, createGrowthAnalytics, gaMeasurementId, growthPage } from "../../../lib/growthAnalytics"
import type { Player } from "../../../types/player"

test("economic discovery uses explicit comparable contexts and omits unknown references", () => {
  const { default: Discovery } = loadCatalogModule<typeof import("../../../app/components/PlayerDiscovery")>("app/components/PlayerDiscovery.tsx", {})
  const player = { slug: "fixture-a", marketValue: 5000000, marketCurrency: "EUR",
    economicMarketValue: { provider: "TEST" }, fcIq: { status: "WITHHELD_CONFLICT", roles: [] } } as unknown as Player
  const salary = { salary: { amount: 10000, currency: "EUR", period: "WEEK" as const },
    contractYear: null, clause: { status: "UNKNOWN" as const, amount: null, currency: null }, source: "EA SPORTS FC 27" as const }
  const html = renderToStaticMarkup(createElement(Discovery, { locale: "en", position: "MC", player, gameEconomics: salary }))
  assert.match(html, /maxWeeklyWage=9999/)
  assert.match(html, /economicContext=GAME/)
  assert.match(html, /economicContext=REAL/)
  assert.match(html, /maxValue=4999999/)
  assert.match(html, /excludeSlug=fixture-a/)
  assert.doesNotMatch(html, /discovery_role/)
  const unavailable = renderToStaticMarkup(createElement(Discovery, { locale: "en", position: "MC",
    player: { ...player, marketCurrency: "USD" }, gameEconomics: { ...salary, salary: { ...salary.salary, currency: "USD" } } }))
  assert.doesNotMatch(unavailable, /discovery_value|discovery_wage/)
})

test("discovery opens real filtered catalogs including goalkeeper and English routes", () => {
  const { default: Discovery } = loadCatalogModule<typeof import("../../../app/components/PlayerDiscovery")>("app/components/PlayerDiscovery.tsx", {})
  const html = renderToStaticMarkup(createElement(Discovery, { locale: "en", position: "GOL", leagueSlug: "premier-league" }))
  assert.match(html, /href="\/en\/jogadores\?position=GOL"/)
  assert.match(html, /maxAge=21&amp;position=GOL&amp;sort=potential-desc/)
  assert.match(html, /position=GOL&amp;league=premier-league/)
  assert.match(html, /Age 21 and under/)
  assert.equal((html.match(/<a /g) ?? []).length, 3)
  const partial = renderToStaticMarkup(createElement(Discovery, { locale: "pt", position: "MC" }))
  assert.equal((partial.match(/<a /g) ?? []).length, 2)
  assert.equal(renderToStaticMarkup(createElement(Discovery, { locale: "pt", position: "unknown" })), "")
})

test("recent profiles are bounded, newest first, deduplicated and clearable", () => {
  let raw: string | null = null
  const store = createRecentPlayersStore(() => ({ getItem: () => raw, setItem: (_key, value) => { raw = value } }))
  let notifications = 0
  const unsubscribe = store.subscribe(() => notifications++)
  for (let i = 0; i < 12; i++) store.visit({ slug: `player-${i}`, name: `Player ${i}` })
  store.visit({ slug: "player-5", name: "Updated name" })
  const recent = parseRecentPlayers(store.getSnapshot())
  assert.equal(recent.length, RECENT_PLAYERS_LIMIT)
  assert.deepEqual(recent[0], { slug: "player-5", name: "Updated name" })
  assert.equal(new Set(recent.map((p) => p.slug)).size, RECENT_PLAYERS_LIMIT)
  const before = notifications
  store.visit(recent[0])
  assert.equal(notifications, before, "repeated mount must not cause an update loop")
  store.clear()
  assert.equal(store.getSnapshot(), "[]")
  unsubscribe()
  store.visit({ slug: "a", name: "A" })
  assert.equal(notifications, before + 1)
})

test("recent profiles reject malformed storage and URLs, and tolerate blocked storage", () => {
  for (const raw of [null, "{}", "[", "x".repeat(20_001), '[{"slug":"//evil.test","name":"Bad"}]']) assert.deepEqual(parseRecentPlayers(raw), [])
  const store = createRecentPlayersStore(() => { throw new Error("Blocked") })
  store.visit({ slug: "a", name: "Player A" })
  store.visit({ slug: "bad/path", name: "Bad" })
  assert.deepEqual(parseRecentPlayers(store.getSnapshot()), [{ slug: "a", name: "Player A" }])
  store.clear()
  assert.equal(store.getSnapshot(), "[]")
  const server = createRecentPlayersStore(() => undefined)
  assert.equal(server.getSnapshot(), "[]")
})

test("measurement only accepts public routes and uses safe navigation identities", () => {
  assert.equal(gaMeasurementId("G-ABC1234567"), "G-ABC1234567")
  for (const id of [undefined, "", "G-123<script>", "UA-123456", "G-abcd1234"]) assert.equal(gaMeasurementId(id), null)
  for (const path of ["/api/players", "/pt/admin", "/pt/admin/a", "/xx/jogadores", "/pt/jogadores/a/secret", "/pt/unknown", "//evil.test"]) assert.equal(growthPage(path), null)
  assert.equal(growthPage("/pt/jogadores/a", "catalog=search%3Dprivate")?.key, "/pt/jogadores/a?")
  assert.equal(growthPage("/pt/jogadores", "page=2&bad=secret")?.key, "/pt/jogadores?page=2")
  assert.equal(growthPage("/en/jogadores/a/vida-real")?.pageType, "jogadores_real")
  assert.equal(growthPage("/pt/jogadores/a/historico")?.pageType, "jogadores_history")
  assert.equal(growthPage("/en/selecoes-nacionais/123")?.pageType, "selecoes-nacionais_profile")
})

test("measurement counts route visits once, keeps actions separate and stops on revocation", () => {
  const commands: unknown[][] = []
  const switches: unknown[][] = []
  const analytics = createGrowthAnalytics({ send: (...args) => commands.push(args), disable: (...args) => switches.push(args) })
  analytics.action("profile_open")
  assert.equal(commands.length, 0)
  analytics.page("G-ABC1234567", "https://futscout.test", "/pt/jogadores", "search=private-name&page=2")
  analytics.page("G-ABC1234567", "https://futscout.test", "/pt/jogadores", "search=private-name&page=2")
  analytics.action("discovery_youth")
  analytics.action("arbitrary_private_value")
  analytics.page("G-ABC1234567", "https://futscout.test", "/pt/jogadores/a", "catalog=private-name")
  analytics.page("G-ABC1234567", "https://futscout.test", "/pt/jogadores", "page=2")
  const views = commands.filter((command) => command[1] === "page_view")
  assert.equal(views.length, 3, "back navigation is a new view; repeated effects and clicks are not")
  assert.equal(commands.filter((command) => command[1] === "discovery_youth").length, 1)
  const contexts = commands.filter((command) => command[0] === "config").map((command) => command[2] as { page_location: string })
  assert.deepEqual(contexts.map((context) => context.page_location), [
    "https://futscout.test/pt/jogadores", "https://futscout.test/pt/jogadores/a", "https://futscout.test/pt/jogadores",
  ])
  assert.ok(!JSON.stringify(commands).includes("private-name"))
  const config = commands.find((command) => command[0] === "config")?.[2] as Record<string, unknown>
  assert.equal(config.send_page_view, false)
  assert.equal(config.allow_google_signals, false)
  analytics.stop()
  const before = commands.length
  analytics.action("profile_open")
  assert.equal(commands.length, before)
  assert.deepEqual(switches.at(-1), ["G-ABC1234567", true])
  analytics.page("G-ABC1234567", "https://futscout.test", "/pt/jogadores", "page=2")
  assert.equal(commands.filter((command) => command[1] === "page_view").length, 4)
  analytics.page("G-ABC1234567", "https://futscout.test", "/pt/admin")
  const afterInvalid = commands.length
  analytics.action("profile_open")
  assert.equal(commands.length, afterInvalid)
  assert.deepEqual(switches.at(-1), ["G-ABC1234567", true])
})

test("analytics preference defaults closed and works without browser storage", () => {
  let raw: string | null = "invalid"
  const store = createAnalyticsPreferenceStore(() => ({
    getItem: (key) => { assert.equal(key, ANALYTICS_PREFERENCE_KEY); return raw },
    setItem: (_key, value) => { raw = value },
  }))
  assert.equal(store.getSnapshot(), "unknown")
  store.set("granted")
  assert.equal(store.getSnapshot(), "granted")
  store.set("denied")
  assert.equal(store.getSnapshot(), "denied")
  const blocked = createAnalyticsPreferenceStore(() => { throw new Error("Blocked") })
  assert.equal(blocked.getSnapshot(), "unknown")
  blocked.set("denied")
  assert.equal(blocked.getSnapshot(), "denied")
})
