import data from './bodyTypes1199.json'
import type { NativeFc27Profile } from './nativeFc27Profile.server'
const players = new Map(data.players.map(row => [String(row[0]), {dob:String(row[1]), code:Number(row[2])}]))
export function bodyType1199(profile: NativeFc27Profile | null | undefined, locale: 'pt' | 'en') {
  if (!profile) return null
  const row = players.get(profile.eaId)
  if (!row || row.dob !== profile.dateOfBirth.slice(0,10)) return null
  const label = data.labels[String(row.code) as keyof typeof data.labels]
  return label ? {code:row.code, label:label[locale], provenance:'NATIVE_CODE_WITH_CROSS_VALIDATED_DICTIONARY' as const} : null
}
