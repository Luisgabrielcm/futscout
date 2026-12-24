import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { selectedEaCatalog, selectedEaPlayer } from './selectedEaCatalog.server'
import type { NativeGameLoan, NativeNationalTeam } from './eaNativeGameContext'
import type { CareerObservation, MoneyField } from './eaNativeEconomicContinuity'
import { gameCareerTraits, type CareerTraitKey } from './fc27CareerTraits'

export type NativeFc27Profile = {
  eaId: string; dateOfBirth: string; eaPotential: number; weightKg: number; internationalReputation: number
  rosterVersion?: string
  rosterContractYear?: number
  contractRosterVersion?: string
  rosterWeeklyWageEur?: number
  squadWageRosterVersion?: string
  careerMoney?: Partial<Record<MoneyField, Pick<CareerObservation, 'amount' | 'rosterVersion' | 'currency' | 'releaseClauseAbsent'>>>
  careerScouting?: { currency: 'USD'; weeklyWage: number; displayedXvt: number; contractYear?: number; careerDate?: string }
  careerTraits?: CareerTraitKey[]
  gameShirtName?: string
  gameNationalTeams?: NativeNationalTeam[]
  gameLoan?: NativeGameLoan | null
  bodyCode?: number | null
  calculatedAccelerate?: 'Controlled' | 'Explosive' | 'Lengthy' | null
  gameClub: { eaTeamId: string; name: string } | null
  gameClubShirtNumber: number | null; shirtNumberStatus: string
  goalkeeperGeneralAttributes: Record<string, number> | null
}
type Data = { schemaVersion: number; source: { edition: string; version: number }; players: Record<string, NativeFc27Profile> }
const expected = '3e554708ba217c8d7c06a695e3f0795f75baf2b2a6eda66ba78a266c98836015'
let loaded: Data | undefined
function data(): Data {
  if (loaded) return loaded
  let bytes: Buffer
  try { bytes = fs.readFileSync(path.join(process.cwd(), 'private/native-profile/1199.json')) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT' && selectedEaCatalog()) {
      return { schemaVersion: 1, source: { edition: 'FC27', version: 1199 }, players: {} }
    }
    throw error
  }
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw Error('NATIVE_PROFILE_INTEGRITY_FAILED')
  const parsed = JSON.parse(bytes.toString('utf8')) as Data
  if (parsed.schemaVersion !== 1 || parsed.source.edition !== 'FC27' || parsed.source.version !== 1199 || Object.keys(parsed.players).length !== 19258) throw Error('NATIVE_PROFILE_SCOPE_FAILED')
  for (const [id, row] of Object.entries(parsed.players)) {
    if (id !== row.eaId || !Number.isInteger(row.eaPotential) || row.eaPotential < 1 || row.eaPotential > 99 || !Number.isInteger(row.weightKg) || row.weightKg <= 0 || row.internationalReputation < 1 || row.internationalReputation > 5) throw Error('NATIVE_PROFILE_ROW_INVALID')
  }
  loaded = parsed
  return parsed
}
export function nativeProfile(eaId?: string | null, identity?: { id?: string; dateOfBirth?: Date | null }): NativeFc27Profile | null {
  if (eaId && identity) {
    const row = selectedEaPlayer({ ...identity, externalId: eaId })
    if (row && row.potential !== null && row.weight !== null && row.reputation !== null) return {
      eaId, dateOfBirth: row.gameBirthDate ?? row.birthDate, eaPotential: row.potential, weightKg: row.weight,
      internationalReputation: row.reputation, rosterVersion: row.lastVersion, bodyCode: row.bodyCode,
      rosterContractYear: row.contractUntilYear, contractRosterVersion: row.contractRosterVersion, rosterWeeklyWageEur: row.squadWeeklyWageEur,
      squadWageRosterVersion: row.squadWageRosterVersion,
      careerMoney: row.careerMoney && Object.fromEntries(Object.entries(row.careerMoney).map(([field, { amount, rosterVersion, currency, releaseClauseAbsent }]) =>
        [field, { amount, rosterVersion, currency, releaseClauseAbsent }])),
      careerTraits: row.gameTraitFlags && gameCareerTraits(row.gameTraitFlags[1]),
      careerScouting: row.careerScouting && { currency: row.careerScouting.currency,
        weeklyWage: row.careerScouting.weeklyWage, displayedXvt: row.careerScouting.displayedXvt,
        contractYear: row.careerScouting.contractYear, careerDate: row.careerScouting.careerDate },
      gameShirtName: row.gameShirtName, gameNationalTeams: row.gameNationalTeams, gameLoan: row.gameLoan,
      calculatedAccelerate: row.accelerate, gameClub: row.club ? { eaTeamId: row.club.eaId, name: row.club.name } : null,
      gameClubShirtNumber: row.club?.shirt ?? null, shirtNumberStatus: row.club?.shirt == null ? 'UNKNOWN' : 'CONFIRMED',
      goalkeeperGeneralAttributes: row.goalkeeperGeneralAttributes ?? null
    }
  }
  return eaId ? data().players[eaId] ?? null : null
}
export function nativePotentialIds(min?: number, max?: number): string[] {
  return Object.values(data().players).filter(p => (min === undefined || p.eaPotential >= min) && (max === undefined || p.eaPotential <= max)).map(p => p.eaId)
}
let potentialJSON: string | undefined
export function nativePotentialJson(): string {
  if (potentialJSON !== undefined) return potentialJSON
  const registry = data()
  const json = JSON.stringify(Object.values(registry.players).map(p => ({ eaId: p.eaId, potential: p.eaPotential })))
  if (loaded) potentialJSON = json
  return json
}
