import type { FcIqRole, FcIqView } from "./fcIq"

export type SquadFcIqRole = Pick<FcIqRole, "code" | "position" | "name" | "familiarity" | "availableFocuses">
export type SquadFcIq = { status: FcIqView["status"]; roles: SquadFcIqRole[]; unresolvedCount?: number; unresolved?: number[] }

// Evidence and roster identifiers remain in the internal shared reader. Only
// fields needed for role presentation and existing planning reach squad clients.
export function publicSquadFcIq(value: FcIqView | undefined): SquadFcIq | undefined {
  return value ? { status: value.status, unresolvedCount: value.unresolved.length,
    roles: value.roles.map(role => ({ code: role.code, position: role.position, name: role.name, familiarity: role.familiarity,
      ...(role.availableFocuses ? { availableFocuses: role.availableFocuses } : {}) })) } : undefined
}
