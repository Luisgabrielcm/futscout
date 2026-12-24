import data from './nativeRunStyles1199.json'
import type {NativeFc27Profile} from './nativeFc27Profile.server'
const rows=new Map(data.players.map(row=>[String(row[0]),row]))
export function nativeRunStyle1199(profile:NativeFc27Profile|null|undefined,locale:'pt'|'en'){
 if(!profile)return null
 const row=rows.get(profile.eaId)
 if(!row||row[1]!==profile.dateOfBirth.slice(0,10))return null
 const key=row[2] as keyof typeof data.styles|null
 const cadenceKey=row[3] as keyof typeof data.cadenceScales|null
 const style=key?data.styles[key]:undefined
 return {style:style?{key:key!,label:style[locale],nativeName:style.en}:null,cadence:cadenceKey?{key:cadenceKey,scale:data.cadenceScales[cadenceKey]}:null,provenance:'EXPLICIT_NATIVE_LIST_MEMBERSHIP' as const,effectiveSelectionConfirmed:false as const}
}
