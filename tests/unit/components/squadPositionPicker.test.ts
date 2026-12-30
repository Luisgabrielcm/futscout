import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import ts from "typescript"
import * as jsxRuntime from "react/jsx-runtime"
import { PLAYER_SEARCH_POSITIONS } from "../../../lib/playerCatalogParams"
import type { SquadMember } from "../../../lib/squadPlanning"

type Node = { type?: unknown; props?: Record<string, unknown> }
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes)
  if (!value || typeof value !== "object") return []
  const node = value as Node
  if (node.type === 'views') return [node, ...nodes(node.props?.cards)]
  return [node, ...nodes(node.props?.children)]
}
function text(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).join("")
  if (value && typeof value === "object") return text((value as Node).props?.children)
  return typeof value === "string" || typeof value === "number" ? String(value) : ""
}
const member = (slug: string): SquadMember => ({ id: slug, slug, name: slug, position: "PD", baseOverall: 80, age: 23, potential: 85, club: "Club", market: null, weeklyWage: null })
function harness(overrides: Record<string, unknown> = {}) {
  const state: unknown[] = [], effects: { deps: unknown[]; cleanup?: () => void }[] = []
  let cursor = 0, effectCursor = 0, tree: unknown
  const pending: (() => void)[] = [], selected: string[] = []
  const requests: { url: string; signal: AbortSignal; resolve: (response: unknown) => void; reject: (error: Error) => void }[] = []
  const react = {
    useState(initial: unknown) {
      const i = cursor++
      if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial
      return [state[i], (next: unknown) => { state[i] = typeof next === "function" ? next(state[i]) : next }]
    },
    useRef() {
      const i = cursor++
      return state[i] ??= { current: { showModal() {}, close() {} } }
    },
    useEffect(action: () => (() => void) | undefined, deps: unknown[]) {
      const i = effectCursor++, previous = effects[i]
      if (!previous || deps.some((dep, index) => !Object.is(dep, previous.deps[index]))) pending.push(() => {
        previous?.cleanup?.(); effects[i] = { deps, cleanup: action() }
      })
    },
  }
  const compiledModule = { exports: {} as { default: (props: object) => unknown } }
  const code = ts.transpileModule(readFileSync("app/components/SquadPositionPicker.tsx", "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText
  const dependencies: Record<string, unknown> = {
    react, "react/jsx-runtime": jsxRuntime, "next/link": "a", "../../lib/i18n/presentation": { displayPosition: (value: string) => value },
    "../../lib/connectedNavigation": { playerProfileHref: (_locale: string, slug: string) => "/player/" + slug },
    "../../lib/playerCatalogParams": { PLAYER_SEARCH_POSITIONS }, "./SquadCandidateCard": "candidate",
    "./SquadPositionPicker.module.css": {},
    "./CatalogViews": "views", "./PlayerImage": "img",
  }
  runInNewContext(code, { module: compiledModule, exports: compiledModule.exports, AbortController, URLSearchParams,
    document: { activeElement: null }, HTMLElement: class {},
    require: (name: string) => { assert.ok(Object.hasOwn(dependencies, name), name); return dependencies[name] },
    fetch: (url: string, { signal }: { signal: AbortSignal }) => new Promise((resolve, reject) => requests.push({ url, signal, resolve, reject })),
  })
  function render(players: SquadMember[] = [member("roster")]) {
    cursor = 0; effectCursor = 0
    tree = compiledModule.exports.default({ locale: "en", context: "REAL", position: "PD", players, blocked: [], full: false, roster: ["roster"], select: (slug: string) => selected.push(slug), close() {}, ...overrides })
    pending.splice(0).forEach(effect => effect())
    return tree
  }
  function find(predicate: (node: Node) => boolean) { const result = nodes(tree).find(predicate); assert.ok(result); return result }
  return {
    render, requests, selected,
    click(label: string) { const node = find(node => node.type === "button" && text(node) === label); (node.props!.onClick as () => void)() },
    input(value: string) { (find(node => node.type === "input" && node.props?.name === "q").props!.onChange as (event: object) => void)({ target: { value } }) },
    submit() { (find(node => node.type === "form").props!.onSubmit as (event: object) => void)({ preventDefault() {} }) },
    candidates: () => nodes(tree).filter(node => node.type === "candidate"),
    busy: () => find(node => node.type === "section").props!["aria-busy"],
    content: () => text(tree),
    async succeed(index: number, players: SquadMember[]) { requests[index].resolve({ ok: true, json: async () => ({ players, totalPages: 2 }) }); await new Promise(resolve => setImmediate(resolve)) },
    async fail(index: number) { requests[index].reject(new Error("NETWORK")); await new Promise(resolve => setImmediate(resolve)) },
  }
}

test("typing does not duplicate queries; newer results survive a late aborted response", async () => {
  const h = harness()
  h.render(); h.click("Search catalogue"); h.render()
  assert.equal(h.requests.length, 1)
  assert.match(h.requests[0].url, /context=REAL/)
  assert.match(h.requests[0].url, /position=PD/)
  h.input("new"); h.render()
  assert.equal(h.requests.length, 1)
  h.submit(); h.render()
  assert.equal(h.requests.length, 2)
  assert.equal(h.requests[0].signal.aborted, true)
  assert.equal(h.busy(), true)
  await h.succeed(1, [member("new")]); h.render()
  assert.equal(h.busy(), false)
  assert.equal((h.candidates()[0].props!.player as SquadMember).slug, "new")
  await h.succeed(0, [member("stale")]); h.render()
  assert.equal((h.candidates()[0].props!.player as SquadMember).slug, "new")
  h.click("Search catalogue"); h.render()
  assert.equal(h.requests.length, 2)
})

test("empty compatible roster opens catalogue and distinguishes pending, failed and empty responses", async () => {
  const h = harness()
  h.render([])
  assert.equal(h.requests.length, 1)
  assert.match(h.content(), /Loading players/)
  assert.doesNotMatch(h.content(), /No players found/)
  await h.fail(0); h.render([])
  assert.match(h.content(), /Could not search/)
  assert.doesNotMatch(h.content(), /No players found/)
  h.click("Try again"); h.render([])
  await h.succeed(1, []); h.render([])
  assert.match(h.content(), /No players found/)
  h.click("My squad (0)"); h.render([])
  assert.equal(h.requests[1].signal.aborted, true)
})

test("candidate selection is staged until the single named confirmation is used", () => {
  const h = harness()
  h.render()
  const inspect = h.candidates()[0].props!.inspect as () => void
  inspect()
  h.render()
  assert.deepEqual(h.selected, [])
  assert.match(h.content(), /Selected: roster/)
  h.click("Assign roster")
  assert.deepEqual(h.selected, ["roster"])
})

test("refresh and failure retain valid candidate cards while preventing stale assignment", async () => {
  const h=harness()
  h.render();h.click("Search catalogue");h.render()
  await h.succeed(0,[member("valid")]);h.render()
  h.input("updated");h.render();h.submit();h.render()
  assert.equal((h.candidates()[0].props!.player as SquadMember).slug,"valid")
  assert.equal(h.candidates()[0].props!.disabled,true)
  assert.match(h.content(),/Loading players/)
  await h.fail(1);h.render()
  assert.equal((h.candidates()[0].props!.player as SquadMember).slug,"valid")
  assert.equal(h.candidates()[0].props!.disabled,true)
  assert.match(h.content(),/Could not search/)
  assert.deepEqual(h.selected,[])
})


test("general search preserves query and all positions, fetching once and adding only after confirmation", async () => {
  const h = harness({ position: undefined, initialQuery: "Club", blocked: ["roster"] })
  h.render()
  assert.equal(h.requests.length, 1)
  const query = new URL(h.requests[0].url, "http://localhost").searchParams
  assert.equal(query.get("q"), "Club")
  assert.equal(query.get("position"), "")
  assert.match(h.content(), /without replacing a starter/)
  await h.succeed(0, [member("new"), member("roster")]); h.render()
  assert.equal(h.candidates()[1].props!.disabled, true)
  ;(h.candidates()[0].props!.inspect as () => void)(); h.render()
  assert.deepEqual(h.selected, [])
  assert.equal(h.requests.length, 1)
  h.click("Add new")
  assert.deepEqual(h.selected, ["new"])
})

test("general search preserves draft on cancellation and keeps capacity protections", async () => {
  const queries: string[] = []
  const h = harness({ position: undefined, full: true, onQueryChange: (query: string) => queries.push(query) })
  h.render(); await h.succeed(0, [member("new")]); h.render()
  assert.equal(h.candidates()[0].props!.disabled, true)
  h.input("another club"); h.render()
  assert.deepEqual(queries, ["another club"])
  assert.equal(h.requests.length, 1)
  h.click("Cancel")
  assert.deepEqual(h.selected, [])
})
