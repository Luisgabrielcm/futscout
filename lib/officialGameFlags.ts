import data from './officialGameFlags.json'
import { publishedGameNationalCrest } from './sharedCatalogueVisuals'
const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[.\s]+/g,' ').trim()
export function officialGameFlag(country?:string|null){return country?data.flags.find(r=>r.aliases.some(a=>normalized(a)===normalized(country)))?.src:null}
export function officialGameNationalCrest(eaTeamId:string){return publishedGameNationalCrest(eaTeamId)??(data.nationalTeams as Record<string,{src:string}>)[eaTeamId]?.src??null}
