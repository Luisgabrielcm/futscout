import { getCountryAliases, getCountryFlag } from "./countryFlags"
import { countryNames } from "./i18n/countryNames"
import { nationalityDemonyms } from './nationalityDemonyms'
import { normalizeSearch } from './searchNormalization'

const special:Record<string,readonly[string,string]>={'GB-ENG':['Inglaterra','England'],'GB-SCT':['Escócia','Scotland'],'GB-WLS':['País de Gales','Wales'],'GB-NIR':['Irlanda do Norte','Northern Ireland']}
export function portugueseDemonymForms(word:string):string[]{
  let feminine=word,plural=word+'s'
  if(word.endsWith('ês')){feminine=word.slice(0,-2)+'esa';plural=word.slice(0,-2)+'eses'}
  else if(word.endsWith('ão')){feminine=word.slice(0,-2)+'ã';plural=word==='alemão'?'alemães':word==='letão'?'letões':word+'s'}
  else if(word.endsWith('ol')){feminine=word+'a';plural=word.slice(0,-2)+'óis'}
  else if(word.endsWith('o'))feminine=word.slice(0,-1)+'a'
  else if(word.endsWith('eu'))feminine=word.slice(0,-2)+'eia'
  return [...new Set([word,feminine,plural,feminine+'s',...(word==='afegão'?['afegães']:[])])]
}
function englishForms(word:string){
  const forms=[word]
  if(!/(ese|ish|ch|ss|scots)$/i.test(word))forms.push(word+'s')
  if(/^(French|English|Welsh|Irish|Dutch)$/i.test(word))forms.push(word+'man',word+'men',word+'woman',word+'women')
  return forms
}
export const nationalitySearchEntries=nationalityDemonyms.map(row=>{
  const code=getCountryFlag(row.country)?.code??getCountryFlag(row.localized??'')?.code??Object.entries(countryNames).find(([,names])=>names.some(name=>normalizeSearch(name)===normalizeSearch(row.country)))?.[0]
  const names=[row.country,...getCountryAliases(code??row.country),...(row.localized?[row.localized]:[]),...(code?(special[code]??countryNames[code]??[]):[])]
  const aliases=[...new Set([...names,...row.pt.flatMap(portugueseDemonymForms),...row.en.flatMap(englishForms)].map(normalizeSearch).filter(Boolean))]
  return {country:row.country,code,names:[...new Set(names)],aliases}
})
const lookup=new Map<string,typeof nationalitySearchEntries>()
for(const row of nationalitySearchEntries)for(const alias of row.aliases){const values=lookup.get(alias)??[];if(!values.includes(row))values.push(row);lookup.set(alias,values)}
// Bare Congo and Congolese are ambiguous queries, not an identity decision.
lookup.set('congo',nationalitySearchEntries.filter(row=>['Congo','Congo DR'].includes(row.country)))

// Exact localized country names expand a read-only search, never a stored
// identity or route key. Partial/unknown text retains the ordinary text search.
export function nationalitySearchAliases(search: string): string[] {
  const term = normalizeSearch(search)
  if (!term) return []
  const aliases = new Set(getCountryAliases(search))
  for(const entry of lookup.get(term)??[])for(const name of entry.names)aliases.add(name)
  return [...aliases]
}

/** A selected canonical country is an identity, not an ambiguous query word. */
export function nationalityFilterAliases(value:string):string[]{
 const exact=nationalitySearchEntries.find(row=>row.country===value)
 return exact?[...exact.names]:nationalitySearchAliases(value)
}

/** Keep ambiguous demonyms plural in meaning without merging country IDs. */
export function nationalityQueryValue(match:{term:string;countries:string[]}):string{
 if(match.countries.length===1)return match.countries[0]
 const expected=new Set(match.countries)
 if(!nationalitySearchEntries.some(row=>normalizeSearch(row.country)===match.term))return match.term
 return nationalitySearchEntries.filter(row=>expected.has(row.country)).flatMap(row=>row.aliases).find(alias=>{
   const entries=lookup.get(alias)??[]
   return alias.length>=3&&!nationalitySearchEntries.some(row=>normalizeSearch(row.country)===alias)&&entries.length===expected.size&&entries.every(row=>expected.has(row.country))
 })??match.term
}

/** Whole words/phrases only. A lexical alias never proves an extra nationality. */
export function nationalityQueryMatches(query:string){
  const text=normalizeSearch(query),matches:{term:string;countries:string[]}[]=[]
  for(const [term,entries]of lookup){if(term.length<3)continue
    if((' '+text+' ').includes(' '+term+' '))matches.push({term,countries:entries.map(entry=>entry.country)})
  }
  return matches.sort((a,b)=>b.term.length-a.term.length)
}
