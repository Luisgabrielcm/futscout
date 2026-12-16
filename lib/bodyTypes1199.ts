import data from './bodyTypes1199.json'
import provisionalData from './bodyTypes1199Provisional.json'
import type { NativeFc27Profile } from './nativeFc27Profile.server'
const players = new Map(data.players.map(row => [String(row[0]), {dob:String(row[1]), code:Number(row[2])}]))
const provisional = new Map(provisionalData.players.map(row=>[row.eaId,row]))
export function bodyType1199(profile: NativeFc27Profile | null | undefined, locale: 'pt' | 'en') {
  if (!profile) return null
  if (profile.rosterVersion && profile.rosterVersion !== '1199') {
    const label = data.labels[String(profile.bodyCode) as keyof typeof data.labels]
    return label && profile.bodyCode != null ? { code: profile.bodyCode, label: label[locale], provenance: 'NATIVE_CODE_WITH_CROSS_VALIDATED_DICTIONARY' as const } : null
  }
  const external=provisional.get(profile.eaId)
  if(external && external.dateOfBirth===profile.dateOfBirth.slice(0,10)) return {code:external.nativeCode,label:locale==='pt'?'Único':'Unique',provenance:'EXTERNAL_PROVISIONAL' as const,confidence:external.confidence,sources:external.sources,divergence:external.unresolvedDivergence}
  const row = players.get(profile.eaId)
  if (!row || row.dob !== profile.dateOfBirth.slice(0,10)) return null
  const label = data.labels[String(row.code) as keyof typeof data.labels]
  return label ? {code:row.code, label:label[locale], provenance:'NATIVE_CODE_WITH_CROSS_VALIDATED_DICTIONARY' as const} : null
}
