import { normalizePlayerSlugs, FAVORITES_LIMIT, isPlayerSlug } from "./playerSelections"
import type { ScoutContext } from "./scoutWorkspace"

export const SQUAD_LIMIT = 16
export const SQUAD_PLAYER_LIMIT = FAVORITES_LIMIT
export const SQUAD_FORMATIONS = {
  "4-3-3": [["PE", "ATA", "PD"], ["MC", "VOL", "MC"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-2-3-1": [["ATA"], ["ME", "MEI", "MD"], ["VOL", "VOL"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "4-4-2": [["ATA", "ATA"], ["ME", "MC", "MC", "MD"], ["LE", "ZAG", "ZAG", "LD"], ["GOL"]],
  "3-5-2": [["ATA", "ATA"], ["ME", "MC", "VOL", "MC", "MD"], ["ZAG", "ZAG", "ZAG"], ["GOL"]],
} as const
export type SquadFormation = keyof typeof SQUAD_FORMATIONS
export type Squad = {
  id: string
  name: string
  context: ScoutContext
  formation: SquadFormation
  players: string[]
  lineup: Record<string, string>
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
    squads.push({ id: value.id, name: squadName(value.name), context: value.context === "REAL" ? "REAL" : "GAME", formation, players, lineup })
    if (squads.length === SQUAD_LIMIT) break
  }
  return squads
}

export function fitsSquadPosition(player: SquadPlayer, position: string) {
  return [player.position, player.secondaryPosition, ...(player.secondaryPositions ?? [])].includes(position)
}

// Only registered positions participate. A maximum matching avoids consuming a
// versatile player before a teammate who can fill just one vacant position.
export function arrangeSquad(squad: Squad, players: readonly SquadPlayer[]) {
  const available = players.filter(player => squad.players.includes(player.slug))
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
  return { ...squad, lineup: Object.fromEntries([...assigned].map(([slug, slot]) => [slot, slug])) }
}

// Shared command boundary for UI and future Scout IA proposals. It never writes
// catalogue data and keeps each squad bound to its original context.
export function updateSquad(squad: Squad, command: SquadCommand): Squad {
  const next = { ...squad, players: [...squad.players], lineup: { ...squad.lineup } }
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
    return next
  }
  if (command.type === "arrange") return arrangeSquad(next, command.players)
  if (command.type === "import") return { ...next, players: normalizePlayerSlugs([...next.players, ...command.players], SQUAD_PLAYER_LIMIT) }
  if (!isPlayerSlug(command.slug)) return squad
  if (command.type === "remove") return { ...next, players: next.players.filter(slug => slug !== command.slug),
    lineup: Object.fromEntries(Object.entries(next.lineup).filter(([, slug]) => slug !== command.slug)) }
  if (command.type === "add" && !next.players.includes(command.slug)) {
    if (next.players.length >= SQUAD_PLAYER_LIMIT) return squad
    next.players.push(command.slug)
  }
  if (!next.players.includes(command.slug)) return squad
  if (command.slot !== undefined && !squadSlots(next.formation).flat().some(slot => slot.id === command.slot)) return squad
  if (command.type === "assign" || command.slot !== undefined) {
    const previousSlot = Object.keys(next.lineup).find(key => next.lineup[key] === command.slug)
    const displaced = command.slot ? next.lineup[command.slot] : undefined
    if (previousSlot) delete next.lineup[previousSlot]
    if (command.slot) next.lineup[command.slot] = command.slug
    if (previousSlot && displaced && displaced !== command.slug) next.lineup[previousSlot] = displaced
  }
  return next
}
