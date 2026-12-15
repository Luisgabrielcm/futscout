import evidence from './nativeNationalShirts1199.json'
import type { NativeFc27Profile } from './nativeFc27Profile.server'
import type { JointTransferViews } from './jointTransferContexts'

type Profile = Pick<NativeFc27Profile, 'eaId' | 'dateOfBirth'> | null | undefined
type Game = JointTransferViews['game'] | undefined
type Team = { eaTeamId: string; name: string; shirt: number }
const rows = evidence.players as Record<string, { dateOfBirth: string; nationalTeams: Team[] }>

function compatible(profile: Profile): readonly Team[] {
  const row = profile && rows[profile.eaId]
  return row && row.dateOfBirth === profile?.dateOfBirth ? row.nationalTeams : []
}

/** Native baseline fallback only; an existing context remains authoritative. */
export function nativeNationalTeams1199(profile: Profile, game: Game): readonly Team[] {
  return game ? [] : compatible(profile)
}

/** National-team numbers never supply a club number or a different snapshot. */
export function nativeNationalShirt1199(profile: Profile, eaTeamId: string, game: Game): number | undefined {
  if (game && (game.displayContext !== 'GAME' || !game.nationalTeams.some(t => t.eaTeamId === eaTeamId))) return undefined
  // evidence on LoanPresentation belongs to a loan, not the roster field.
  const proof = game?.teamAssignments ?? game?.fieldShirts
  if (proof && (proof.rosterVersion !== evidence.source.rosterVersion || proof.snapshotHash !== evidence.source.snapshotHash)) return undefined
  const matches = compatible(profile).filter(t => t.eaTeamId === eaTeamId)
  return matches.length === 1 ? matches[0].shirt : undefined
}
