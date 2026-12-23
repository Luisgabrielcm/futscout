import assert from "node:assert/strict"
import { test } from "node:test"
import { parseSquads, updateSquad, squadSlots, squadRoleOptions, type Squad } from "../../../lib/squadBuilder"
import { parseSquadMoney, squadPublishedMoney, summarizeSquad, type SquadMember } from "../../../lib/squadPlanning"
import { createScoutWorkspace, parseWorkspace, WORKSPACE_KEY, LEGACY_WORKSPACE_KEY } from "../../../lib/scoutWorkspace"

const squad = (): Squad => ({ id: "scenario", name: "Plan", context: "GAME", formation: "4-3-3", players: ["first", "second"], lineup: { "0-1": "first" } })
const member = (slug: string): SquadMember => ({ id: slug, slug, name: slug, position: "ATA", baseOverall: 70, potential: 80, age: 20, club: "Club", market: { amount: 1_000_000, currency: "EUR" }, weeklyWage: { amount: 1000, currency: "EUR" } })

test("club import preserves every identity beyond 24 and refuses silent truncation", () => {
  const players = Array.from({ length: 45 }, (_, index) => `club-player-${index}`)
  const result = updateSquad(squad(), { type: "club", players, club: { slug: "my-club", name: "My club" }, replace: true })
  assert.deepEqual(result.players, players)
  assert.deepEqual(result.lineup, {})
  assert.equal(parseSquads([result])[0].players.length, 45)
  const oversized = Array.from({ length: 129 }, (_, index) => `player-${index}`)
  assert.deepEqual(updateSquad(result, { type: "club", players: oversized, club: { slug: "club", name: "Club" }, replace: true }), result)
  const merged = updateSquad(result, { type: "club", players, club: { slug: "my-club", name: "My club" }, replace: false })
  assert.deepEqual(merged.players, result.players)
})

test("signings, sales and loan fees balance budgets without changing player references", () => {
  let state = updateSquad(squad(), { type: "budget", budget: { amount: 10_000_000, currency: "EUR" }, wageBudget: { amount: 5000, currency: "EUR" } })
  state = updateSquad(state, { type: "plan", slug: "first", plan: { kind: "SELL", fee: { amount: 2_000_000, currency: "EUR" }, wage: null } })
  state = updateSquad(state, { type: "plan", slug: "second", plan: { kind: "BUY", fee: { amount: 3_000_000, currency: "EUR" }, wage: { amount: 2000, currency: "EUR" } } })
  assert.deepEqual(state.players, squad().players)
  assert.deepEqual(state.lineup, {})
  const summary = summarizeSquad(state, [member("first"), member("second")])
  assert.equal(summary.balance?.amount, 9_000_000)
  assert.equal(summary.wages.EUR, 2000)
  assert.equal(summary.wageRoom?.amount, 3000)
  assert.equal(summary.remaining, 1)
  assert.equal(summary.market.EUR, 1_000_000)
  assert.equal(summary.age.value, 20)
})

test("loan salary responsibility stays unknown until an explicit planned share is supplied", () => {
  let state = updateSquad(squad(), { type: "plan", slug: "first", plan: { kind: "LOAN_OUT", fee: { amount: 0, currency: "EUR" }, wage: null, loanMonths: 12 } })
  state = updateSquad(state, { type: "plan", slug: "second", plan: { kind: "LOAN_IN", fee: { amount: 100, currency: "EUR" }, wage: null, loanMonths: 6 } })
  let result = summarizeSquad(state, [member("first"), member("second")])
  assert.equal(result.wagesKnown, 0)
  assert.equal(result.loanWagesMissing, 1)
  assert.deepEqual(result.wages, {})
  state = updateSquad(state, { type: "plan", slug: "first", plan: { kind: "LOAN_OUT", fee: { amount: 0, currency: "EUR" }, wage: { amount: 300, currency: "EUR" }, loanMonths: 12 } })
  result = summarizeSquad(state, [member("first"), member("second")])
  assert.equal(result.wages.EUR, 300)
  assert.equal(result.loanWagesMissing, 0)
})

test("currencies never merge or convert and missing fees remain visibly incomplete", () => {
  let state = updateSquad(squad(), { type: "budget", budget: { amount: 1000, currency: "EUR" }, wageBudget: null })
  state = updateSquad(state, { type: "plan", slug: "first", plan: { kind: "BUY", fee: { amount: 500, currency: "USD" }, wage: null } })
  state = updateSquad(state, { type: "plan", slug: "second", plan: { kind: "SELL", fee: null, wage: null } })
  const result = summarizeSquad(state, [member("first"), member("second")])
  assert.equal(result.balance?.amount, 1000)
  assert.deepEqual(result.otherCashCurrencies, ["USD"])
  assert.equal(result.feesMissing, 1)
  assert.equal(result.spending.USD, 500)
  assert.equal(parseSquadMoney({ amount: -1, currency: "EUR" }), null)
  assert.equal(parseSquadMoney({ amount: 1, currency: "UNKNOWN" }), null)
})

test("an imported active loan does not assign the full observed salary to its playing club", () => {
  const initial = { ...squad(), players: ["first"] }
  const observed = { ...member("first"), loanSalaryUnknown: true as const }
  const result = summarizeSquad(initial, [observed])
  assert.equal(result.wagesKnown, 0)
  assert.deepEqual(result.wages, {})
  const agreed = updateSquad(initial, { type: "plan", slug: "first", plan: { kind: "KEEP", fee: null, wage: { amount: 400, currency: "EUR" } } })
  assert.equal(summarizeSquad(agreed, [observed]).wages.EUR, 400)
  assert.equal(observed.weeklyWage?.amount, 1000)
})

test("published money retains locale, original currency and weekly period guards", () => {
  assert.deepEqual(squadPublishedMoney("US$ 2.200/semana", "pt", true), { amount: 2200, currency: "USD" })
  assert.deepEqual(squadPublishedMoney("€ 2,200/week", "en", true), { amount: 2200, currency: "EUR" })
  assert.deepEqual(squadPublishedMoney("R$ 1.234,50", "pt"), { amount: 1234.5, currency: "BRL" })
  assert.equal(squadPublishedMoney("€ 12,000/year", "en", true), null)
  assert.equal(squadPublishedMoney("N/D", "pt"), null)
  assert.deepEqual(squadPublishedMoney("€ 0", "en"), { amount: 0, currency: "EUR" })
})

test("FC IQ choices follow the exact slot and reject unsupported focuses", () => {
  const state = squad()
  const role = squadRoleOptions("ATA")[0]
  assert(role)
  let result = updateSquad(state, { type: "role", slug: "first", code: role.code, focus: role.availableFocuses?.[0] })
  assert.equal(result.roles?.first.code, role.code)
  assert.deepEqual(updateSquad(result, { type: "role", slug: "first", code: role.code, focus: "invented" }), result)
  result = updateSquad(result, { type: "assign", slug: "first", slot: "3-0" })
  assert.deepEqual(result.roles, {})
  assert.equal(squadSlots(result.formation).flat().find(item => item.id === "3-0")?.position, "GOL")
})

test("legacy squads migrate without lost lineup and duplicated scenarios isolate all planning inputs", () => {
  let raw: string | null = null
  const store = createScoutWorkspace(() => ({ getItem: () => raw, setItem: (_key, value) => { raw = value } }))
  store.createSquad("one", "First", "GAME", squad())
  store.updateSquad("one", { type: "budget", budget: { amount: 1000, currency: "EUR" }, wageBudget: null })
  const first = parseWorkspace(store.snapshot()).squads[0]
  store.createSquad("two", "Alternative", "GAME", first)
  store.updateSquad("two", { type: "budget", budget: { amount: 2000, currency: "EUR" }, wageBudget: null })
  store.updateSquad("two", { type: "plan", slug: "first", plan: { kind: "SELL", fee: null, wage: null } })
  const [original, alternative] = parseWorkspace(store.snapshot()).squads
  assert.equal(original.budget?.amount, 1000)
  assert.equal(alternative.budget?.amount, 2000)
  assert.equal(original.lineup["0-1"], "first")
  assert.deepEqual(alternative.lineup, {})
  assert.equal(original.plans?.first, undefined)
})

test("legacy browser tabs cannot erase the financial scenarios after additive preference migration", () => {
  const legacy = JSON.stringify({ context: "GAME", searches: [], lists: [{ id: "favorites", name: "Keep", players: ["first"] }], squads: [squad()], history: [], resume: {} })
  const values = new Map([[LEGACY_WORKSPACE_KEY, legacy]])
  const storage = () => ({ getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } })
  const store = createScoutWorkspace(storage)
  assert.equal(parseWorkspace(store.snapshot()).squads[0].lineup["0-1"], "first")
  store.updateSquad("scenario", { type: "budget", budget: { amount: 1000, currency: "EUR" }, wageBudget: null })
  assert(values.has(WORKSPACE_KEY))
  assert.equal(values.get(LEGACY_WORKSPACE_KEY), legacy)
  values.set(LEGACY_WORKSPACE_KEY, JSON.stringify({ ...JSON.parse(legacy), history: [{ href: "/jogadores", at: Date.now() }] }))
  store.notify()
  const restored = parseWorkspace(createScoutWorkspace(storage).snapshot())
  assert.equal(restored.squads[0].budget?.amount, 1000)
  assert.equal(restored.lists[0].players[0], "first")
})
