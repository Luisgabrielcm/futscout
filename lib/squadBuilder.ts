import { normalizePlayerSlugs, isPlayerSlug } from "./playerSelections"
import type { ScoutContext } from "./scoutWorkspace"
import { FC_IQ_CODES } from "./fcIq"
import { parseSquadMoney, parseSquadPlans, type SquadMoney, type SquadPlan } from "./squadPlanning"

export const SQUAD_LIMIT = 16
export const SQUAD_PLAYER_LIMIT = 128
export const SQUAD_FORMATIONS = {
  "4-3-3": [["PE", "ATA", "PD"], ["MC", "VOL", "MC"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-2-3-1": [["ATA"], ["ME", "MEI", "MD"], ["VOL", "VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-4-2": [["ATA", "ATA"], ["ME", "MC", "MC", "MD"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "3-5-2": [["ATA", "ATA"], ["ME", "MC", "VOL", "MC", "MD"], ["ZAG", "ZAG", "ZAG"], ["GOL"]],
  "3-1-4-2": [["ATA", "ATA"], ["ME", "MC", "MC", "MD"], ["VOL"], ["ZAG", "ZAG", "ZAG"], ["GOL"]],
  "3-4-1-2": [["ATA", "ATA"], ["MEI"], ["ME", "MC", "MC", "MD"], ["ZAG", "ZAG", "ZAG"], ["GOL"]],
  "3-4-2-1": [["ATA"], ["MEI", "MEI"], ["ME", "MC", "MC", "MD"], ["ZAG", "ZAG", "ZAG"], ["GOL"]],
  "3-4-3": [["PE", "ATA", "PD"], ["ME", "MC", "MC", "MD"], ["ZAG", "ZAG", "ZAG"], ["GOL"]],
  "4-1-2-1-2": [["ATA", "ATA"], ["MEI"], ["MC", "MC"], ["VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-1-2-1-2-wide": [["ATA", "ATA"], ["MEI"], ["ME", "VOL", "MD"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-1-3-2": [["ATA", "ATA"], ["ME", "MC", "MD"], ["VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-1-4-1": [["ATA"], ["ME", "MC", "MC", "MD"], ["VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-2-1-3": [["PE", "ATA", "PD"], ["MEI"], ["VOL", "VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-2-2-2": [["ATA", "ATA"], ["MEI", "MEI"], ["VOL", "VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-2-3-1-narrow": [["ATA"], ["MEI", "MEI", "MEI"], ["VOL", "VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-3-1-2": [["ATA", "ATA"], ["MEI"], ["MC", "MC", "MC"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-3-2-1": [["ATA"], ["MEI", "MEI"], ["MC", "MC", "MC"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-3-3-flat": [["PE", "ATA", "PD"], ["MC", "MC", "MC"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-3-3-attack": [["PE", "ATA", "PD"], ["MC", "MEI", "MC"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-3-3-defend": [["PE", "ATA", "PD"], ["VOL", "MC", "VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-4-1-1": [["ATA"], ["MEI"], ["ME", "MC", "MC", "MD"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-4-2-holding": [["ATA", "ATA"], ["ME", "VOL", "VOL", "MD"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-5-1": [["ATA"], ["ME", "MC", "MC", "MC", "MD"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "5-2-1-2": [["ATA", "ATA"], ["MEI"], ["MC", "MC"], ["LE", "ZAG", "ZAG", "ZAG", "LD"], ["GOL"]],
  "5-3-2": [["ATA", "ATA"], ["MC", "MC", "MC"], ["LE", "ZAG", "ZAG", "ZAG", "LD"], ["GOL"]],
  "5-4-1": [["ATA"], ["ME", "MC", "MC", "MD"], ["LE", "ZAG", "ZAG", "ZAG", "LD"], ["GOL"]],
} as const
export type SquadFormation = keyof typeof SQUAD_FORMATIONS
export type SquadLineupSource = { kind: "NATIVE" | "SUGGESTED" | "CUSTOM"; version?: string; sourceSha256?: string; clubEaId?: string }
export type SquadSetup = { formation: SquadFormation; lineup: Record<string, string>; source: SquadLineupSource }
export type Squad = {
  id: string
  name: string
  context: ScoutContext
  formation: SquadFormation
  players: string[]
  lineup: Record<string, string>
  roles?: Record<string, { code: number; focus?: string }>
  plans?: Record<string, SquadPlan>
  budget?: SquadMoney | null
  wageBudget?: SquadMoney | null
  lineupSource?: SquadLineupSource
  sourceClub?: { slug: string; name: string }
}
export type SquadPlayer = { slug: string; position: string; secondaryPosition?: string | null; secondaryPositions?: string[]; baseOverall?: number; fcIq?: import("./squadFcIq").SquadFcIq }
export type SquadCommand =
  | { type: "add"; slug: string; slot?: string }
  | { type: "remove"; slug: string }
  | { type: "assign"; slug: string; slot?: string }
  | { type: "formation"; formation: SquadFormation }
  | { type: "rename"; name: string }
  | { type: "import"; players: string[] }
  | { type: "arrange"; players: SquadPlayer[] }
  | { type: "club"; players: string[]; club: { slug: string; name: string }; replace: boolean; setup?: SquadSetup; candidates?: SquadPlayer[] }
  | { type: "plan"; slug: string; plan: SquadPlan }
  | { type: "budget"; budget: SquadMoney | null; wageBudget: SquadMoney | null }
  | { type: "role"; slug: string; code: number | null; focus?: string }

export function squadSlots(formation: SquadFormation) {
  return SQUAD_FORMATIONS[formation].map((row, rowIndex) => row.map((position, index) => ({
    id: `${rowIndex}-${index}`, position,
  })))
}

export function squadName(value: unknown) {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 64) : ""
}

export function parseSquads(input: unknown): Squad[] {
  if (!Array.isArray(input)) return []
  const squads: Squad[] = []
  for (const value of input.slice(0, 64)) {
    if (!value || typeof value !== "object" || typeof value.id !== "string" ||
      !/^[a-z0-9-]{1,72}$/.test(value.id) || squads.some(item => item.id === value.id) || !squadName(value.name)) continue
    const formation: SquadFormation = Object.hasOwn(SQUAD_FORMATIONS, value.formation) ? value.formation : "4-3-3"
    const players = normalizePlayerSlugs(value.players, SQUAD_PLAYER_LIMIT)
    const lineup: Record<string, string> = {}
    const placed = new Set<string>()
    for (const slot of squadSlots(formation).flat()) {
      const slug = value.lineup?.[slot.id]
      if (typeof slug === "string" && players.includes(slug) && !placed.has(slug)) {
        lineup[slot.id] = slug
        placed.add(slug)
      }
    }
    const roles: NonNullable<Squad["roles"]> = {}
    for (const slug of players) {
      const role = value.roles?.[slug], code = role?.code
      const slot = squadSlots(formation).flat().find(item => lineup[item.id] === slug)
      const definition = FC_IQ_CODES[code]
      if (Number.isInteger(code) && definition && (!slot || definition.position === slot.position)) roles[slug] = {
        code, ...(typeof role.focus === "string" && definition.availableFocuses?.includes(role.focus) ? { focus: role.focus } : {}),
      }
    }
    squads.push({ id: value.id, name: squadName(value.name), context: value.context === "REAL" ? "REAL" : "GAME", formation, players, lineup,
      ...(value.lineupSource && ["NATIVE", "SUGGESTED", "CUSTOM"].includes(value.lineupSource.kind) ? { lineupSource: { kind: value.lineupSource.kind, ...(typeof value.lineupSource.version === "string" ? { version: value.lineupSource.version.slice(0, 12) } : {}), ...(/^[a-f0-9]{64}$/.test(value.lineupSource.sourceSha256) ? { sourceSha256: value.lineupSource.sourceSha256 } : {}), ...(/^\d{1,12}$/.test(value.lineupSource.clubEaId) ? { clubEaId: value.lineupSource.clubEaId } : {}) } } : {}),
      roles, plans: parseSquadPlans(value.plans, players), budget: parseSquadMoney(value.budget), wageBudget: parseSquadMoney(value.wageBudget),
      ...(isPlayerSlug(value.sourceClub?.slug) && squadName(value.sourceClub?.name) ? { sourceClub: { slug: value.sourceClub.slug, name: squadName(value.sourceClub.name) } } : {}),
    })
    if (squads.length === SQUAD_LIMIT) break
  }
  return squads
}

export function fitsSquadPosition(player: SquadPlayer, position: string) {
  return [player.position, player.secondaryPosition, ...(player.secondaryPositions ?? [])].includes(position)
}

// Build off-state; only a complete validated roster may enter the workspace.
export function createSquadFromClub(id: string, context: ScoutContext, command: SquadCommand): Squad | null {
  if (command.type !== "club" || !isPlayerSlug(id) || !command.players.length ||
    command.players.length > SQUAD_PLAYER_LIMIT || new Set(command.players).size !== command.players.length ||
    command.players.some(slug => !isPlayerSlug(slug))) return null
  const empty: Squad = { id, name: squadName(command.club.name), context, formation: "4-3-3", players: [], lineup: {} }
  const imported = updateSquad(empty, { ...command, replace: true })
  return imported !== empty && imported.players.length === command.players.length ? imported : null
}

export function squadRoleOptions(position: string) {
  return Object.entries(FC_IQ_CODES).filter(([, role]) => role.position === position)
    .filter(([, role], index, rows) => rows.findIndex(([, other]) => other.name === role.name) === index)
    .map(([code, role]) => ({ ...role, code: Number(code) }))
}

function reconcileRoles(squad: Squad): Squad {
  const slots = squadSlots(squad.formation).flat()
  const roles = Object.fromEntries(Object.entries(squad.roles ?? {}).filter(([slug, role]) => {
    const slot = slots.find(item => squad.lineup[item.id] === slug)
    return squad.players.includes(slug) && (!slot || FC_IQ_CODES[role.code]?.position === slot.position)
  }))
  return { ...squad, roles }
}

// Only registered positions participate. A maximum matching avoids consuming a
// versatile player before a teammate who can fill just one vacant position.
export function arrangeSquad(squad: Squad, players: readonly SquadPlayer[], preserve = false) {
  const available = players.filter(player => squad.players.includes(player.slug) && !["SELL", "LOAN_OUT"].includes(squad.plans?.[player.slug]?.kind ?? "KEEP"))
  const slots = squadSlots(squad.formation).flat()
  const locked = new Set(preserve ? Object.keys(squad.lineup) : [])
  const assigned = new Map<string, string>(preserve ? Object.entries(squad.lineup).map(([slot, slug]) => [slug, slot]) : [])
  const occupants = new Map<string, string>(preserve ? Object.entries(squad.lineup) : [])
  function place(player: SquadPlayer, visited: Set<string>): boolean {
    for (const slot of slots) {
      if (locked.has(slot.id) || visited.has(slot.id) || !fitsSquadPosition(player, slot.position)) continue
      visited.add(slot.id)
      const previous = occupants.get(slot.id)
      const teammate = available.find(item => item.slug === previous)
      if (!teammate || place(teammate, visited)) {
        occupants.set(slot.id, player.slug)
        assigned.set(player.slug, slot.id)
        return true
      }
    }
    return false
  }
  for (const player of available) if (!assigned.has(player.slug)) place(player, new Set())
  return reconcileRoles({ ...squad, lineupSource: { kind: preserve ? "CUSTOM" : "SUGGESTED" }, lineup: Object.fromEntries([...assigned].map(([slug, slot]) => [slot, slug])) })
}

// Shared command boundary for UI and future Scout IA proposals. It never writes
// catalogue data and keeps each squad bound to its original context.
export function updateSquad(squad: Squad, command: SquadCommand): Squad {
  const next = { ...squad, players: [...squad.players], lineup: { ...squad.lineup } }
  if (command.type === "budget") return { ...next, budget: parseSquadMoney(command.budget), wageBudget: parseSquadMoney(command.wageBudget) }
  if (command.type === "club") {
    const normalized = normalizePlayerSlugs(command.players, SQUAD_PLAYER_LIMIT + 1)
    const players = command.replace ? normalized : normalizePlayerSlugs([...next.players, ...normalized], SQUAD_PLAYER_LIMIT + 1)
    if (players.length > SQUAD_PLAYER_LIMIT || !isPlayerSlug(command.club.slug) || !squadName(command.club.name)) return squad
    const imported = { ...next, players, sourceClub: { slug: command.club.slug, name: squadName(command.club.name) },
      ...(command.replace ? { lineup: {}, roles: {}, plans: {} } : {}) }
    if (!command.replace && Object.keys(next.lineup).length) return command.candidates ? arrangeSquad(imported, command.candidates, true) : imported
    const setup = command.setup
    if (setup && Object.hasOwn(SQUAD_FORMATIONS, setup.formation)) {
      const slots = new Set(squadSlots(setup.formation).flat().map(slot => slot.id))
      const entries = Object.entries(setup.lineup)
      if (entries.length === 11 && new Set(entries.map(([, slug]) => slug)).size === 11 && entries.every(([slot, slug]) => slots.has(slot) && players.includes(slug)))
        return reconcileRoles({ ...imported, formation: setup.formation, lineup: { ...setup.lineup }, lineupSource: { ...setup.source } })
    }
    return command.candidates ? suggestSquad(imported, command.candidates) : imported
  }
  if (command.type === "rename") return { ...next, name: squadName(command.name) || squad.name }
  if (command.type === "formation") {
    if (!Object.hasOwn(SQUAD_FORMATIONS, command.formation)) return squad
    const oldSlots = squadSlots(squad.formation).flat()
    const old = oldSlots.map(slot => ({ position: slot.position, slug: squad.lineup[slot.id] }))
    next.lineupSource = { kind: "CUSTOM" }
    next.formation = command.formation
    next.lineup = {}
    for (const slot of squadSlots(next.formation).flat()) {
      const match = old.find(item => item.position === slot.position && item.slug)
      if (match?.slug) { next.lineup[slot.id] = match.slug; match.slug = "" }
    }
    return reconcileRoles(next)
  }
  if (command.type === "arrange") return arrangeSquad(next, command.players)
  if (command.type === "import") return { ...next, players: normalizePlayerSlugs([...next.players, ...command.players], SQUAD_PLAYER_LIMIT) }
  if (!isPlayerSlug(command.slug)) return squad
  if (command.type === "plan") {
    if (!next.players.includes(command.slug)) return squad
    const plans = parseSquadPlans({ [command.slug]: command.plan }, [command.slug])
    if (!plans[command.slug]) return squad
    if (["SELL", "LOAN_OUT"].includes(plans[command.slug].kind)) { next.lineupSource = { kind: "CUSTOM" }; next.lineup = Object.fromEntries(Object.entries(next.lineup).filter(([, slug]) => slug !== command.slug)) }
    return { ...next, plans: { ...next.plans, ...plans } }
  }
  if (command.type === "role") {
    if (!next.players.includes(command.slug)) return squad
    const roles = { ...next.roles }
    if (command.code === null) { delete roles[command.slug]; return { ...next, roles } }
    const definition = FC_IQ_CODES[command.code]
    const slot = squadSlots(next.formation).flat().find(item => next.lineup[item.id] === command.slug)
    if (!definition || slot && definition.position !== slot.position || command.focus !== undefined && !definition.availableFocuses?.includes(command.focus)) return squad
    roles[command.slug] = { code: command.code, ...(command.focus ? { focus: command.focus } : {}) }
    return { ...next, roles }
  }
  if (command.type === "remove") {
    if (Object.values(next.lineup).includes(command.slug)) next.lineupSource = { kind: "CUSTOM" }
    const plans = { ...next.plans }, roles = { ...next.roles }
    delete plans[command.slug]; delete roles[command.slug]
    return { ...next, plans, roles, players: next.players.filter(slug => slug !== command.slug),
      lineup: Object.fromEntries(Object.entries(next.lineup).filter(([, slug]) => slug !== command.slug)) }
  }
  if (command.type === "add" && !next.players.includes(command.slug)) {
    if (next.players.length >= SQUAD_PLAYER_LIMIT) return squad
    next.players.push(command.slug)
  }
  if (!next.players.includes(command.slug) || ["SELL", "LOAN_OUT"].includes(next.plans?.[command.slug]?.kind ?? "KEEP")) return squad
  if (command.slot !== undefined && !squadSlots(next.formation).flat().some(slot => slot.id === command.slot)) return squad
  if (command.type === "assign" || command.slot !== undefined) {
    next.lineupSource = { kind: "CUSTOM" }
    const previousSlot = Object.keys(next.lineup).find(key => next.lineup[key] === command.slug)
    const displaced = command.slot ? next.lineup[command.slot] : undefined
    if (previousSlot) delete next.lineup[previousSlot]
    if (command.slot) next.lineup[command.slot] = command.slug
    if (previousSlot && displaced && displaced !== command.slug) next.lineup[previousSlot] = displaced
  }
  return reconcileRoles(next)
}

export function preferredSquadRole(player: SquadPlayer, position: string) {
  const native = [...(player.fcIq?.roles ?? [])].filter(role => role.position === position).sort((a,b) => b.familiarity.length - a.familiarity.length || a.code - b.code)
  return native[0]?.code ?? squadRoleOptions(position)[0]?.code
}
export function suggestSquad(squad: Squad, players: readonly SquadPlayer[]) {
  const ranked = [...players].sort((a,b) => (b.baseOverall ?? 0) - (a.baseOverall ?? 0) || a.slug.localeCompare(b.slug))
  let best = squad, score = -1
  const bySlug = new Map(ranked.map(player => [player.slug, player]))
  for (const formation of [squad.formation, ...Object.keys(SQUAD_FORMATIONS).filter(key => key !== squad.formation) as SquadFormation[]]) {
    const trial = arrangeSquad({ ...squad, formation, lineup: {}, roles: {} }, ranked)
    const value = Object.keys(trial.lineup).length * 1_000_000 + Object.values(trial.lineup).reduce((sum, slug) => sum + (bySlug.get(slug)?.baseOverall ?? 0),0) * 100
    if (value > score) { best = trial; score = value }
  }
  return best
}

// Check saved state at commit time, including edits made while fetching a club.
export function squadNeedsReplacementConfirmation(squad: Squad) {
  return squad.players.length > 0 || Object.keys(squad.lineup).length > 0 ||
    Object.keys(squad.roles ?? {}).length > 0 || Object.keys(squad.plans ?? {}).length > 0 || squad.formation !== "4-3-3"
}
