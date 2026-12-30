import type {GetPlayersParams} from './playerCatalogParams'
import {nationalityQueryMatches,nationalityQueryValue,nationalitySearchAliases} from './nationalitySearch'
import {normalizeSearch,searchRelevance,searchTokens} from './searchNormalization'
// Data revisions invalidate observations; this version invalidates old query semantics.
export const GLOBAL_SEARCH_VERSION='deterministic-intent-v4'

export type SearchEntities={clubs:readonly {id:string;name:string;league?:string;aliases?:readonly string[];discoverable?:boolean}[];leagues:readonly {slug:string;name:string;aliases?:readonly string[];discoverable?:boolean}[]}
export type SearchPlan={filters:GetPlayersParams;remainder:string;players:boolean;structured:boolean;literal:boolean}
const positions:readonly [string,readonly string[]][]=[
 ['goleiro,goleiros,goleira,goleiras,goalkeeper,goalkeepers,keeper,keepers,gol,gk',['GOL']],
 ['zagueiro,zagueiros,zagueira,zagueiras,defesa central,defesas centrais,centre back,centre backs,center back,center backs,zag,cb',['ZAG']],
 ['lateral direito,laterais direitos,right back,right backs,ld,rb',['LD']],
 ['lateral esquerdo,laterais esquerdos,left back,left backs,le,lb',['LE']],
 ['lateral,laterais,fullback,fullbacks,full back,full backs',['LD','LE']],
 ['volante,volantes,defensive midfielder,defensive midfielders,vol,cdm',['VOL']],
 ['meia central,meias centrais,central midfielder,central midfielders,mc,cm',['MC']],
 ['meia ofensivo,meias ofensivos,attacking midfielder,attacking midfielders,mei,cam',['MEI']],
 ['ponta direito,pontas direitos,right winger,right wingers,pd,rw',['PD']],
 ['ponta esquerdo,pontas esquerdos,left winger,left wingers,pe,lw',['PE']],
 ['ponta,pontas,winger,wingers',['PD','PE']],
 ['segundo atacante,segundos atacantes,second striker,second strikers,sa,cf',['SA']],
 ['centroavante,centroavantes,striker,strikers,ata,st',['ATA']],
 ['atacante,atacantes,attacker,attackers,forward,forwards',['ATA','SA','PE','PD']],
 ['meio campista,meio campistas,meia,meias,midfielder,midfielders',['VOL','MC','MEI','ME','MD']],
 ['defensor,defensores,defender,defenders',['ZAG','LD','LE']],
 ['meia direito,right midfielder,md,rm',['MD']],['meia esquerdo,left midfielder,me,lm',['ME']],
]
const phrases=positions.flatMap(([names,values])=>names.split(',').map(name=>({name,values}))).sort((a,b)=>b.name.length-a.name.length)
const connectors=new Set('de do da dos das no na nos nas of from in for the with com jogadores jogador players player'.split(' '))
const trimConnectors=(v:string)=>{const words=v.trim().split(' ');while(words.length&&connectors.has(words[0]))words.shift();while(words.length&&connectors.has(words.at(-1)!))words.pop();return words.join(' ')}
function removePhrase(text:string,phrase:string){return (' '+text+' ').replace(' '+phrase+' ',' ').trim().replace(/\s+/g,' ')}
function money(raw:string){
 const plain=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const m=plain.match(/(?:por\s+)?(?:ate|no maximo|up to|under|at most)\s*(?:€\s*|eur\s*)?(\d[\d.,]*)\s*([kmb])?(?:\s*(?:euros?|eur))?\b/)
 if(!m)return null
 let digits=m[1]
 if(/^\d{1,3}(?:[.,]\d{3})+$/.test(digits))digits=digits.replace(/[.,]/g,'')
 else if(digits.includes(',')&&digits.includes('.')){const separator=digits.lastIndexOf(',')>digits.lastIndexOf('.')?',':'.';digits=digits.replace(separator==='.'?/,/g:/\./g,'').replace(',','.')}
 else digits=digits.replace(',','.')
 const value=Number(digits)*({k:1000,m:1000000,b:1000000000}[m[2]]??1)
 return Number.isSafeInteger(value)&&value>=0?{text:m[0],value:plain.slice(m.index!,m.index!+5)==='under'?value-1:value}:null
}
/** Grammar is deliberately finite; no fuzzy identity matches, models or external calls. */
export function planGlobalSearch(raw:string):SearchPlan {
 const input=raw.trim().slice(0,200)
 if(/^"[^"]+"$/.test(input))return{filters:{},remainder:input.slice(1,-1),players:true,structured:false,literal:true}
 let text=normalizeSearch(input),structured=false
 const players=/^(?:jogadores?|players?)\b/.test(text)
 if(!text&&input)return{filters:{},remainder:input,players:true,structured:false,literal:true}
 const filters:GetPlayersParams={}
 const amount=money(input)
 if(amount){filters.maxValue=amount.value;text=removePhrase(text,normalizeSearch(amount.text));structured=true}
 const potential=text.match(/\b(?:potencial|potential)\s*(acima de|maior que|above|over|pelo menos|at least|a partir de|de)?\s*(\d{1,2})\b/)
 if(potential){const n=Number(potential[2])+(/^(acima de|maior que|above|over)$/.test(potential[1]??'')?1:0);if(n<=99){filters.minPotential=n;text=removePhrase(text,potential[0]);structured=true}}
 for(const [terms,state]of [['agentes livres,agente livre,sem clube,free agents,free agent','FREE_AGENT'],['emprestados,emprestado,on loan,loan players','LOAN'],['com clube,with a club','CLUB']] as const){
   const found=terms.split(',').find(term=>(' '+text+' ').includes(' '+term+' '));if(found){filters.clubState=state;text=removePhrase(text,found);structured=true;break}
 }
 const young=['jovens,jovem,young players,young prospects,young'.split(',')].flat().find(term=>(' '+text+' ').includes(' '+term+' '))
 if(young){filters.maxAge=23;text=removePhrase(text,young);structured=true}
 // Protect whole country names first: St. Lucia is not the position ST.
 const countrySpan=nationalityQueryMatches(text)[0]
 const positionText=countrySpan?removePhrase(text,countrySpan.term):text
 // Abbreviations inside a full name are not positional intent: José Sá is
 // a goalkeeper, not a query for SA. Standalone/qualified codes still work.
 const position=phrases.find(row=>(' '+positionText+' ').includes(' '+row.name+' ')&&
   (row.name.length>3||trimConnectors(positionText)===row.name))
 if(position){if(position.values.length===1)filters.position=position.values[0] as GetPlayersParams['position'];else filters.positions=position.values.join(',');text=removePhrase(text,position.name);structured=true}
 const nations=nationalityQueryMatches(text),nation=nations[0]
 if(nation){const remaining=trimConnectors(removePhrase(text,nation.term));
   // Surnames such as Will French must remain names, not a nationality AND Will.
   if(!remaining||structured||players||/\b(?:jogadores?|players?)\b/.test(text)){
     filters.nationality=nationalityQueryValue(nation);text=removePhrase(text,nation.term);structured=true
   }
 }
 const remainder=structured||players?trimConnectors(text):input
 return {filters,remainder,players:players||structured,structured,literal:false}
}
export function searchEntityMatches<T extends {name:string;aliases?:readonly string[]}>(values:readonly T[],query:string):T[]{
 return values.map(value=>({value,score:Math.max(...[value.name,...(value.aliases??[])].map(name=>searchRelevance(name,query)))})).filter(r=>r.score>0).sort((a,b)=>b.score-a.score||a.value.name.localeCompare(b.value.name)).map(row=>row.value)
}
/** Prefer exact identities; public/native presence disambiguates duplicate exact
 * labels. Partial queries retain all matches, including independent Real clubs. */
export function resolveEntityMatches<T extends {name:string;aliases?:readonly string[];discoverable?:boolean}>(values:readonly T[],query:string):T[]{
 const matches=searchEntityMatches(values,query)
 const exact=matches.filter(row=>[row.name,...(row.aliases??[])].some(name=>searchRelevance(name,query)===4))
 const canonical=exact.filter(row=>row.discoverable===true)
 return canonical.length?canonical:exact.length?exact:matches
}
/** Prefixes belong in suggestions, not automatic entity-intent decisions.
 * Son must not silently become a search for Sønderjyske or Sonnenhof. */
export function entityIntentMatches<T extends {name:string;aliases?:readonly string[];discoverable?:boolean}>(values:readonly T[],query:string):T[]{
 const words=searchTokens(query)
 return words.length?resolveEntityMatches(values,query).filter(row=>[row.name,...(row.aliases??[])].some(name=>{
   const known=new Set(searchTokens(name));return words.every(word=>known.has(word))
 })):[]
}
export const requestsEntityPlayers=(query:string)=>/^(?:jogadores?|players?)\s+(?:de|do|da|dos|das|from|of)\b/.test(normalizeSearch(query))
/** A query changes only the dimensions it explicitly names; other filters stay. */
export function resolvePlayerSearch(input:GetPlayersParams,entities?:SearchEntities,clubAliases:readonly string[]=[]):GetPlayersParams {
 if(!input.search?.trim()||input.searchKind==='name')return input
 let plan=planGlobalSearch(input.search)
 if(!plan.structured&&!plan.literal&&entities){
   const country=nationalityQueryMatches(input.search)[0]
   const rest=country?trimConnectors(removePhrase(normalizeSearch(input.search),country.term)):''
   if(rest&&(searchEntityMatches(entities.clubs,rest).length||searchEntityMatches(entities.leagues,rest).length))plan=planGlobalSearch('players '+input.search)
 }
 const filters={...Object.fromEntries(Object.entries(input).filter(([,v])=>v!==undefined)),...plan.filters} as GetPlayersParams
 if(plan.filters.positions&&!plan.filters.position)delete filters.position
 if(plan.filters.position)delete filters.positions
 let remainder=plan.remainder
 if(!plan.literal&&remainder&&entities){
   const match=requestsEntityPlayers(input.search)?resolveEntityMatches:entityIntentMatches
   const clubs=match(entities.clubs,remainder),leagues=match(entities.leagues,remainder)
   if(clubs.length||requestsEntityPlayers(input.search)&&clubAliases.length){filters.clubSearch=remainder;delete filters.currentClub;remainder=''}
   else if(leagues.length){if(leagues.length===1){filters.league=leagues[0].slug;delete filters.leagueSearch}else{filters.leagueSearch=remainder;delete filters.league}remainder=''}
 }
 return {...filters,search:remainder||undefined,searchKind:remainder?'name':undefined}
}
export function globalSearchTarget(query:string,entities:SearchEntities){
 const plan=planGlobalSearch(query)
 if(!plan.players&&!plan.literal){
   if(entityIntentMatches(entities.clubs,plan.remainder).length)return{area:'clubes' as const,filters:{search:plan.remainder}}
   if(entityIntentMatches(entities.leagues,plan.remainder).length)return{area:'ligas' as const,filters:{search:plan.remainder}}
 }
 return{area:'jogadores' as const,filters:resolvePlayerSearch({search:query},entities)}
}
export function matchesPlayerSearch(player:{name:string;nationality?:string|null;secondaryNationalities?:readonly string[];position?:string;secondaryPosition?:string|null;secondaryPositions?:readonly string[]},query:string){
 const plan=planGlobalSearch(query)
 const nationalities=[player.nationality,...(player.secondaryNationalities??[])].filter((v):v is string=>typeof v==='string')
 if(plan.filters.nationality){const allowed=new Set(nationalitySearchAliases(plan.filters.nationality).map(normalizeSearch));if(!nationalities.some(n=>allowed.has(normalizeSearch(n))))return false}
 const wanted=plan.filters.positions?.split(',')??(plan.filters.position?[plan.filters.position]:[])
 if(wanted.length&&!wanted.some(p=>[player.position,player.secondaryPosition,...(player.secondaryPositions??[])].includes(p)))return false
 return !plan.remainder||searchRelevance(player.name,plan.remainder)>0
}
export {normalizeSearch,searchRelevance,searchTokens}
