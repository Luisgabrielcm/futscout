import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

export type NativeFc27Profile = {
  eaId: string; dateOfBirth: string; eaPotential: number; weightKg: number; internationalReputation: number
  gameClub: { eaTeamId: string; name: string } | null
  gameClubShirtNumber: number | null; shirtNumberStatus: string
  goalkeeperGeneralAttributes: Record<string, number> | null
}
type Data = { schemaVersion: number; source: { edition: string; version: number }; players: Record<string, NativeFc27Profile> }
const expected = '3e554708ba217c8d7c06a695e3f0795f75baf2b2a6eda66ba78a266c98836015'
let loaded: Data | undefined
function data(): Data {
  if (loaded) return loaded
  const bytes = fs.readFileSync(path.join(process.cwd(), 'private/native-profile/1199.json'))
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw Error('NATIVE_PROFILE_INTEGRITY_FAILED')
  const parsed = JSON.parse(bytes.toString('utf8')) as Data
  if (parsed.schemaVersion !== 1 || parsed.source.edition !== 'FC27' || parsed.source.version !== 1199 || Object.keys(parsed.players).length !== 19258) throw Error('NATIVE_PROFILE_SCOPE_FAILED')
  for (const [id, row] of Object.entries(parsed.players)) {
    if (id !== row.eaId || !Number.isInteger(row.eaPotential) || row.eaPotential < 1 || row.eaPotential > 99 || !Number.isInteger(row.weightKg) || row.weightKg <= 0 || row.internationalReputation < 1 || row.internationalReputation > 5) throw Error('NATIVE_PROFILE_ROW_INVALID')
  }
  loaded = parsed
  return parsed
}
export function nativeProfile(eaId?: string | null): NativeFc27Profile | null {
  return eaId ? data().players[eaId] ?? null : null
}
export function nativePotentialIds(min?: number, max?: number): string[] {
  return Object.values(data().players).filter(p => (min === undefined || p.eaPotential >= min) && (max === undefined || p.eaPotential <= max)).map(p => p.eaId)
}
let potentialJSON: string | undefined
export function nativePotentialJson(): string {
  return potentialJSON ??= JSON.stringify(Object.values(data().players).map(p => ({ eaId: p.eaId, potential: p.eaPotential })))
}
