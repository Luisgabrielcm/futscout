import data from './accelerate1199.json'
import goalkeepers from './accelerateGoalkeepers1199.json'
import type { NativeFc27Profile } from './nativeFc27Profile.server'
export type AccelerateKind = 'Controlled' | 'Explosive' | 'Lengthy'
export type AccelerateInputs = { height: number; agility: number; strength: number; acceleration: number; goalkeeper?: boolean }
export function calculateAccelerateConsensus(a: AccelerateInputs): AccelerateKind | null {
  if(!Number.isInteger(a.height) || a.height < 100 || a.height > 250 ||
    ![a.agility,a.strength,a.acceleration].every(v=>Number.isInteger(v)&&v>=1&&v<=99)) return null
  const explosive=a.height<=182 && a.agility>=65 && a.agility-a.strength>=10 && a.acceleration>=80
  const lengthyOther=a.strength>=65 && a.strength-a.agility>=4 && a.acceleration>=40
  if(explosive) return 'Explosive'
  return lengthyOther && a.height>=185 ? 'Lengthy' : 'Controlled'
}
const rows = new Map(data.players.map(row=>[String(row[0]),row]))
const goalkeeperRows = new Map(goalkeepers.players.map(row=>[String(row[0]),row]))
export function accelerate1199(profile: NativeFc27Profile | null | undefined) {
  if(!profile) return null
  if (profile.rosterVersion && profile.rosterVersion !== '1199') return profile.calculatedAccelerate ? {
    kind: profile.calculatedAccelerate, provenance: 'FUTSCOUT_CALCULATED_NOT_NATIVE' as const,
    rosterVersion: Number(profile.rosterVersion), goalkeeper: goalkeeperRows.has(profile.eaId), nativeCareerApplicability: 'UNKNOWN' as const
  } : null
  const goalkeeper=goalkeeperRows.has(profile.eaId)
  const row=rows.get(profile.eaId) ?? goalkeeperRows.get(profile.eaId)
  if(!row || row[1]!==profile.dateOfBirth.slice(0,10)) return null
  const kind=calculateAccelerateConsensus({height:Number(row[2]),agility:Number(row[3]),strength:Number(row[4]),acceleration:Number(row[5])})
  return kind ? {kind,provenance:'FUTSCOUT_CALCULATED_NOT_NATIVE' as const,rosterVersion:1199 as const,goalkeeper,nativeCareerApplicability:goalkeeper ? 'UNKNOWN' as const : undefined} : null
}
