import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { runInNewContext } from "node:vm"
import ts from "typescript"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import SquadFinance from "../../../app/components/SquadFinance"
import type { Squad } from "../../../lib/squadBuilder"
import type { SquadMember } from "../../../lib/squadPlanning"
import type { useSquadMembers } from "../../../app/components/useSquadMembers"

const member = (slug: string): SquadMember => ({ id: slug, slug, name: slug, position: "ATA", baseOverall: 80,
  age: 24, potential: 85, club: "Test club", market: { amount: 1000000, currency: "EUR" }, weeklyWage: { amount: 1000, currency: "EUR" } })
const squad: Squad = { id: "test", name: "Test", context: "GAME", formation: "4-3-3", players: ["one", "two"], lineup: { "0-1": "one" },
  budget: { amount: 100, currency: "EUR" }, wageBudget: { amount: 1500, currency: "EUR" } }
const finance = (members: SquadMember[], loading = false, value = squad) => renderToStaticMarkup(createElement(SquadFinance, { squad: value, members, locale: "en", loading, execute: () => {} }))

test("pending finances do not report zero coverage, partial totals or confirmed budget trouble", () => {
  const html = finance([], true)
  assert.match(html, /Loading financial details/)
  assert.doesNotMatch(html, /partial|0\/2|budget exceeded/)
  assert.doesNotMatch(html, /<details[^>]*open/)
})
test("settled partial coverage remains explicit and does not claim a complete wage deficit", () => {
  const html = finance([member("one")])
  assert.match(html, /partial/)
  assert.match(html, /Weekly wages.*1\/2/)
  assert.doesNotMatch(html, /Weekly wage budget exceeded/)
})
test("confirmed wage overspend is visible outside collapsed finance and disappears during refresh", () => {
  const html = finance([member("one"), member("two")])
  assert.ok(html.indexOf("Weekly wage budget exceeded") < html.indexOf("<details"))
  assert.doesNotMatch(finance([member("one"), member("two")], true), /budget exceeded/)
})
test("incomplete fees and mixed currencies do not claim a confirmed transfer deficit", () => {
  const value: Squad = { ...squad, plans: {
    one: { kind: "BUY", fee: { amount: 1000, currency: "EUR" }, wage: null },
    two: { kind: "SELL", fee: null, wage: null },
  } }
  assert.doesNotMatch(finance([member("one"), member("two")], false, value), /Transfer budget exceeded/)
  assert.match(finance([member("one"), member("two")], false, { ...value, plans: { ...value.plans, two: { kind: "SELL", fee: { amount: 0, currency: "EUR" }, wage: null } } }), /Transfer budget exceeded/)
})

// Exercise the actual hook with controlled network completion and effect cleanup.
// No browser storage, catalogue API, clock or database is needed.
function hookHarness(initial: SquadMember[] = []) {
  const states: unknown[] = [], effects: { deps: unknown[]; cleanup?: () => void }[] = []
  let cursor = 0, effectCursor = 0
  const pendingEffects: (() => void)[] = []
  const requests: { resolve: (value: unknown) => void; reject: (error: Error) => void; signal: AbortSignal; body: string }[] = []
  const listeners = new Map<string, () => void>()
  const react = {
    useState(value: unknown) {
      const i = cursor++
      if (!(i in states)) states[i] = value
      return [states[i], (next: unknown) => { states[i] = typeof next === "function" ? next(states[i]) : next }]
    },
    useEffect(action: () => (() => void) | undefined, deps: unknown[]) {
      const i = effectCursor++, previous = effects[i]
      if (!previous || deps.some((dep, index) => !Object.is(previous.deps[index], dep))) {
        pendingEffects.push(() => { previous?.cleanup?.(); effects[i] = { deps, cleanup: action() } })
      }
    },
  }
  const compiled = { exports: {} as { useSquadMembers: typeof useSquadMembers } }
  const source = ts.transpileModule(readFileSync(resolve("app/components/useSquadMembers.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  runInNewContext(source, { module: compiled, exports: compiled.exports, require: (name: string) => { assert.equal(name, "react"); return react }, AbortController,
    window: { addEventListener: (name: string, action: () => void) => listeners.set(name, action), removeEventListener: (name: string) => listeners.delete(name) },
    fetch: (_url: string, options: { signal: AbortSignal; body: string }) => new Promise((resolve, reject) => requests.push({ resolve, reject, signal: options.signal, body: options.body })),
  })
  return {
    requests, focus: () => listeners.get("focus")?.(),
    render(slugs = ["one"], locale: "pt" | "en" = "en", lineupVersion?: string) {
      cursor = 0; effectCursor = 0
      const result = compiled.exports.useSquadMembers(slugs, "GAME", locale, initial, ["one"], lineupVersion)
      pendingEffects.splice(0).forEach(effect => effect())
      return result
    },
    async succeed(index: number, players: SquadMember[]) { requests[index].resolve({ ok: true, json: async () => ({ players }) }); await new Promise(resolve => setImmediate(resolve)) },
    async fail(index: number) { requests[index].reject(new Error("NETWORK")); await new Promise(resolve => setImmediate(resolve)) },
  }
}

test("changing a saved native version invalidates the member read without per-player requests", async () => {
  const h=hookHarness([member("one")])
  h.render(["one"],"en","1199")
  assert.equal(JSON.parse(h.requests[0].body).lineupVersion,"1199")
  await h.succeed(0,[{...member("one"),nativeLineupCurrent:true}])
  assert.equal(h.render(["one"],"en","1199").loading,false)
  assert.equal(h.render(["one"],"en","1200").loading,true)
  assert.equal(h.requests[0].signal.aborted,true)
  assert.equal(h.requests.length,2)
  assert.equal(JSON.parse(h.requests[1].body).lineupVersion,"1200")
  await h.succeed(1,[{...member("one"),nativeLineupCurrent:false}])
  assert.equal(h.render(["one"],"en","1200").players[0].nativeLineupCurrent,false)
})
test("matching initial key still loads; refresh preserves known players without duplicate fetches", async () => {
  const h = hookHarness([member("one")])
  assert.equal(h.render().loading, true)
  assert.equal(h.render().players[0].slug, "one")
  assert.equal(h.requests.length, 1)
  await h.succeed(0, [member("one")])
  assert.equal(h.render().loading, false)
  h.focus()
  assert.equal(h.render().loading, true)
  assert.equal(h.render().players.length, 1)
  assert.equal(h.requests.length, 2)
  await h.fail(1)
  assert.equal(h.render().error, true)
  assert.equal(h.render().players.length, 1)
  h.render().retry()
  assert.equal(h.render().loading, true)
  assert.equal(h.render().error, false)
  assert.equal(h.requests.length, 3)
})
test("new roster cancels stale requests, filters cached players and settles a true absence only after response", async () => {
  const h = hookHarness([member("one")])
  h.render()
  const changed = h.render(["two"])
  assert.equal(changed.loading, true)
  assert.equal(changed.players.length, 0)
  assert.equal(h.requests[0].signal.aborted, true)
  await h.succeed(0, [member("one")])
  assert.equal(h.render(["two"]).loading, true)
  await h.succeed(1, [])
  assert.equal(h.render(["two"]).loading, false)
  assert.equal(h.render(["two"]).error, false)
  assert.equal(h.render(["two"]).players.length, 0)
  assert.equal(h.render([], "en").loading, false)
  assert.equal(h.requests.length, 2)
})
test("locale changes do not expose cached presentation from another language", async () => {
  const h = hookHarness([member("one")])
  h.render()
  await h.succeed(0, [member("one")])
  assert.equal(h.render(["one"], "pt").players.length, 0)
  assert.equal(h.render(["one"], "pt").loading, true)
  await h.fail(1)
  assert.equal(h.render(["one"], "pt").players.length, 0)
  assert.equal(h.render(["one"], "pt").error, true)
})
