import assert from "node:assert/strict"
import test from "node:test"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { updateSquad, type Squad, type SquadCommand } from "../../../lib/squadBuilder"
import type { SquadMember } from "../../../lib/squadPlanning"
import * as planning from "../../../lib/squadPlanning"
import type { Locale } from "../../../lib/i18n"

type Node = { type?: unknown; props?: Record<string, unknown> }
function nodes(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(nodes)
  if (!value || typeof value !== "object") return []
  const n = value as Node
  // The shared, stateless pitch now owns the slot render callback. Traverse
  // its real output so the original focus/commands checks still reach buttons.
  const children = typeof n.type === 'function' && n.type.name === 'TacticalPitch'
    ? (n.type as (props: Record<string, unknown>) => unknown)(n.props ?? {}) : n.props?.children
  return [n, ...nodes(children)]
}
function text(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).join("")
  if (value && typeof value === "object") return text((value as Node).props?.children)
  return typeof value === "string" || typeof value === "number" ? String(value) : ""
}
function harness(locale: Locale) {
  const state: unknown[] = [], commands: SquadCommand[] = []
  let cursor = 0, tree: unknown, focused = ""
  let squad: Squad = { id: "qa-squad", name: "QA squad", context: "GAME", formation: "4-3-3", players: ["starter", "reserve"], lineup: { "0-0": "starter" } }
  const players: SquadMember[] = squad.players.map(slug => ({ id: slug, slug, name: slug, position: "PE", baseOverall: 80, potential: 85, age: 24, club: "Test club", market: null, weeklyWage: null }))
  const menu = { open: true, querySelector: () => ({ focus: () => { focused = "manage" } }) }
  const editor = { focus: () => { focused = "editor" } }
  const blank = () => null
  const react = {
    useState(initial: unknown) {
      const i = cursor++
      if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial
      return [state[i], (next: unknown) => { state[i] = typeof next === "function" ? next(state[i]) : next }]
    },
    useRef(initial: unknown) { const i = cursor++; return state[i] ??= { current: initial } },
    useEffect: blank,
  }
  const { default: View } = loadCatalogModule<typeof import("../../../app/components/SquadsView")>("app/components/SquadsView.tsx", {
    react,
    "../../lib/squadPlanning": planning,
    "next/navigation": { useSearchParams: () => new URLSearchParams("context=GAME&squad=qa-squad"), useRouter: () => ({ push: blank, replace: blank }) },
    "./useScoutWorkspace": { useScoutWorkspace: () => ({ squads: [squad], context: "GAME" }), scoutWorkspace: {
      isPersistent: () => true, snapshot: () => JSON.stringify({ squads: [squad], context: "GAME" }),
      updateSquad: (_id: string, command: SquadCommand) => { commands.push(command); squad = updateSquad(squad, command) },
    } },
    "./usePlayerSelections": { usePlayerSelections: () => ({ ready: true, slugs: [] }) },
    "./useSquadMembers": { useSquadMembers: () => ({ players, loading: false, error: false, retry: blank }) },
    "./SquadClubImport": "club-import", "./SquadPositionPicker": "picker",
    "./SquadFinance": { __esModule: true, default: "finance", SquadPlayerPlan: "plan" },
    "./SquadRosterCard": { __esModule: true, default: "reserve-card", SquadRoleBadge: "role", nativeSquadRole: blank },
    "./SquadAllPlayers": "all-players", "./PlayerImage": "photo", "./PlayerActions": "actions",
  }, {
    requestAnimationFrame: (callback: () => void) => callback(),
    FormData: class { constructor(private form: Record<string, unknown>) {} get(key: string) { return this.form[key] } },
  })
  function find(predicate: (n: Node) => boolean) { const n = nodes(tree).find(predicate); assert.ok(n); return n }
  function render() {
    cursor = 0
    tree = View({ locale, context: "GAME", requested: [], players })
    ;(find(n => n.props?.className === "scoutDisclosure squadManage").props!.ref as { current: unknown }).current = menu
    ;(find(n => n.props?.id === "squad-editor").props!.ref as { current: unknown }).current = editor
  }
  render()
  return { render, menu, commands, focused: () => focused, squad: () => squad, find,
    click(label: string) { const n = find(n => ["a", "button"].includes(String(n.type)) && text(n) === label); (n.props!.onClick as () => void)() },
    content: () => text(tree),
  }
}

for (const locale of ["pt", "en"] as const) {
  test(`${locale}: switching squads closes Manage without stealing the destination heading focus`, () => {
    const h = harness(locale)
    const select = h.find(n => n.type === "select" && n.props?.value === "qa-squad")
    ;(select.props!.onChange as (event: unknown) => void)({ target: { value: "other-squad" } })
    assert.equal(h.menu.open, false)
    assert.equal(h.focused(), "")
    assert.deepEqual(h.commands, [])
  })
  test(`${locale}: renaming preserves roster and returns focus to the collapsed Manage summary`, () => {
    const h = harness(locale), before = structuredClone(h.squad())
    const form = h.find(n => n.type === "form" && nodes(n).some(child => child.props?.id === "rename-squad"))
    ;(form.props!.onSubmit as (event: unknown) => void)({ preventDefault() {}, currentTarget: { name: "Renamed QA" } })
    assert.equal(h.menu.open, false); assert.equal(h.focused(), "manage")
    assert.equal(h.squad().name, "Renamed QA")
    assert.deepEqual(h.squad().players, before.players); assert.deepEqual(h.squad().lineup, before.lineup)
    assert.equal(h.commands.length, 1); assert.equal(h.commands[0].type, "rename")
  })
  test(`${locale}: Edit squad focuses the existing formation controls without mutating the squad`, () => {
    const h = harness(locale)
    h.click(locale === "en" ? "Edit squad" : "Editar elenco")
    assert.equal(h.menu.open, false); assert.equal(h.focused(), "editor")
    assert.equal(h.find(n => n.props?.id === "squad-editor").props!.tabIndex, -1)
    assert.deepEqual(h.commands, [])
  })
  test(`${locale}: Escape closes Manage and restores focus; other keys remain native`, () => {
    const h = harness(locale), detail = h.find(n => n.props?.className === "scoutDisclosure squadManage")
    let prevented = false
    const key = detail.props!.onKeyDown as (event: unknown) => void
    key({ key: "Enter", preventDefault() { prevented = true } }); assert.equal(h.menu.open, true); assert.equal(prevented, false)
    key({ key: "Escape", preventDefault() { prevented = true } }); assert.equal(h.menu.open, false); assert.equal(prevented, true); assert.equal(h.focused(), "manage")
    assert.deepEqual(h.commands, [])
  })
  test(`${locale}: cancelling empty-squad creation returns to Manage without creating a squad`, () => {
    const h = harness(locale)
    h.click(locale === "en" ? "Create empty squad" : "Criar elenco vazio"); h.render()
    assert.equal(h.menu.open, false)
    h.click(locale === "en" ? "Cancel" : "Cancelar"); h.render()
    assert.equal(h.focused(), "manage")
    assert.deepEqual(h.commands, [])
    assert.throws(() => h.find(n => n.props?.id === "squad-create"))
  })
  test(`${locale}: a reserve keeps its starting-position command without an empty Position and reserves disclosure`, () => {
    const h = harness(locale), reserve = h.find(n => n.type === "reserve-card" && n.props?.slug === "reserve")
    ;(reserve.props!.inspect as () => void)(); h.render()
    assert.match(h.content(), locale === "en" ? /Choose starting position/ : /Escolher posição titular/)
    assert.doesNotMatch(h.content(), locale === "en" ? /Position and reserves/ : /Posição e reservas/)
    assert.match(h.content(), locale === "en" ? /Role and focus/ : /Função e foco/)
    assert.deepEqual(h.commands, [])
  })
  test(`${locale}: a starting slot retains the position and reserves commands`, () => {
    const h = harness(locale), slot = h.find(n => n.type === "button" && n.props?.className === "squadSlotButton" && String(n.props["aria-label"]).includes("starter"))
    let slotFocused = false
    ;(slot.props!.onClick as (event: unknown) => void)({ currentTarget: { focus() { slotFocused = true } } }); h.render()
    ;(h.find(n => n.type === "picker").props!.close as () => void)(); h.render()
    assert.equal(slotFocused, true)
    assert.match(h.content(), locale === "en" ? /Position and reserves/ : /Posição e reservas/)
    assert.match(h.content(), locale === "en" ? /Move to reserves/ : /Mover à reserva/)
    assert.deepEqual(h.commands, [])
  })
}
