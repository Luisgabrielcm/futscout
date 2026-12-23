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
  sourceClub?: { slug: string; name: string }
}
export type SquadPlayer = { slug: string; position: string; secondaryPosition?: string | null; secondaryPositions?: string[] }
export type SquadCommand =
  | { type: "add"; slug: string; slot?: string }
  | { type: "remove"; slug: string }
  | { type: "assign"; slug: string; slot?: string }
  | { type: "formation"; formation: SquadFormation }
  | { type: "rename"; name: string }
  | { type: "import"; players: string[] }
  | { type: "arrange"; players: SquadPlayer[] }
  | { type: "club"; players: string[]; club: { slug: string; name: string }; replace: boolean }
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
export function arrangeSquad(squad: Squad, players: readonly SquadPlayer[]) {
  const available = players.filter(player => squad.players.includes(player.slug) && !["SELL", "LOAN_OUT"].includes(squad.plans?.[player.slug]?.kind ?? "KEEP"))
  const slots = squadSlots(squad.formation).flat()
  const assigned = new Map<string, string>()
  const occupants = new Map<string, string>()
  function place(player: SquadPlayer, visited: Set<string>): boolean {
    for (const slot of slots) {
      if (visited.has(slot.id) || !fitsSquadPosition(player, slot.position)) continue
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
  for (const player of available) place(player, new Set())
  return reconcileRoles({ ...squad, lineup: Object.fromEntries([...assigned].map(([slug, slot]) => [slot, slug])) })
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
    return { ...next, players, sourceClub: { slug: command.club.slug, name: squadName(command.club.name) },
      ...(command.replace ? { lineup: {}, roles: {}, plans: {} } : {}) }
  }
  if (command.type === "rename") return { ...next, name: squadName(command.name) || squad.name }
  if (command.type === "formation") {
    if (!Object.hasOwn(SQUAD_FORMATIONS, command.formation)) return squad
    const oldSlots = squadSlots(squad.formation).flat()
    const old = oldSlots.map(slot => ({ position: slot.position, slug: squad.lineup[slot.id] }))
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
    if (["SELL", "LOAN_OUT"].includes(plans[command.slug].kind)) next.lineup = Object.fromEntries(Object.entries(next.lineup).filter(([, slug]) => slug !== command.slug))
    return { ...next, plans: { ...next.plans, ...plans } }
  }
  if (command.type === "role") {
    if (!next.players.includes(command.slug)) return squad
    const roles = { ...next.roles }
    if (command.code === null) { delete roles[command.slug]; return { ...next, roles } }
    const definition = FC_IQ_CODES[command.code]
    const slot = squadSlots(next.formation).flat().find(item => next.lineup[item.id] === command.slug)
    if (!definition || !slot || definition.position !== slot.position || command.focus !== undefined && !definition.availableFocuses?.includes(command.focus)) return squad
    roles[command.slug] = { code: command.code, ...(command.focus ? { focus: command.focus } : {}) }
    return { ...next, roles }
  }
  if (command.type === "remove") {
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
    const previousSlot = Object.keys(next.lineup).find(key => next.lineup[key] === command.slug)
    const displaced = command.slot ? next.lineup[command.slot] : undefined
    if (previousSlot) delete next.lineup[previousSlot]
    if (command.slot) next.lineup[command.slot] = command.slug
    if (previousSlot && displaced && displaced !== command.slug) next.lineup[previousSlot] = displaced
  }
  return reconcileRoles(next)
}
