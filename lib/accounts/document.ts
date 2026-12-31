import { normalizePlayerSlugs } from '../playerSelections'
import { parseWorkspace, WORKSPACE_LIMIT } from '../scoutWorkspace'
import { parseSquads } from '../squadBuilder'
import { AccountError, MAX_PERSONAL_BYTES } from './policy'
import { serializedCatalogView } from '../catalogViewSettings'

export type PersonalDocument = {
  version:1
  favorites:{GAME:string[];REAL:string[]}
  workspace:Pick<ReturnType<typeof parseWorkspace>,'lists'|'squads'|'searches'>
  comparisons:{id:string;name:string;context:'GAME'|'REAL';players:string[]}[]
  preferences:{locale?:'pt'|'en';context?:'GAME'|'REAL';catalogView?:string;clubView?:string;catalogViewReal?:string;clubViewReal?:string}
}
export const emptyPersonalDocument=():PersonalDocument=>({version:1,favorites:{GAME:[],REAL:[]},workspace:{lists:[],squads:[],searches:[]},comparisons:[],preferences:{}})
const record=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{}
const boundedArray=(x:unknown,limit:number)=>{if(!Array.isArray(x)||x.length>limit)throw new AccountError('DOCUMENT_LIMIT');return x}
function exactSlugs(x:unknown,limit=24){const raw=boundedArray(x,limit),valid=normalizePlayerSlugs(raw,limit);if(valid.length!==raw.length)throw new AccountError('INVALID_PLAYER_REFERENCES');return valid}
const id=(x:unknown)=>typeof x==='string'&&/^[a-z0-9-]{1,72}$/.test(x)
export function personalDocument(input:unknown):PersonalDocument {
  if(input===undefined||new TextEncoder().encode(JSON.stringify(input)).byteLength>MAX_PERSONAL_BYTES)throw new AccountError('DOCUMENT_LIMIT')
  const v=record(input),f=record(v.favorites),w=record(v.workspace),p=record(v.preferences)
  if(v.version!==1)throw new AccountError('DOCUMENT_VERSION')
  const lists=boundedArray(w.lists,WORKSPACE_LIMIT),squads=boundedArray(w.squads,24),searches=boundedArray(w.searches,WORKSPACE_LIMIT)
  for(const raw of lists){const x=record(raw);if(!id(x.id)||typeof x.name!=='string'||!x.name.trim()||x.name.length>64)throw new AccountError('INVALID_LIST');exactSlugs(x.players)}
  const parsed=parseWorkspace(JSON.stringify({...w,context:p.context}),Date.now())
  if(parsed.lists.length!==lists.length||parsed.squads.length!==squads.length||parsed.searches.length!==searches.length)throw new AccountError('INVALID_WORKSPACE')
  const comparisons=boundedArray(v.comparisons,24).map(raw=>{const c=record(raw);if(!id(c.id)||typeof c.name!=='string'||!c.name.trim()||c.name.length>64||!['GAME','REAL'].includes(c.context as string))throw new AccountError('INVALID_COMPARISON');const players=exactSlugs(c.players,2);if(players.length!==2)throw new AccountError('COMPARISON_REQUIRES_TWO');return{id:c.id as string,name:c.name,context:c.context as 'GAME'|'REAL',players}})
  if(new Set(comparisons.map(x=>x.id)).size!==comparisons.length)throw new AccountError('DUPLICATE_COMPARISON')
  const preferences:PersonalDocument['preferences']={}
  if(p.locale==='pt'||p.locale==='en')preferences.locale=p.locale
  if(p.context==='GAME'||p.context==='REAL')preferences.context=p.context
  for(const key of ['catalogView','clubView','catalogViewReal','clubViewReal'] as const){const value=serializedCatalogView(p[key]);if(value)preferences[key]=value}
  return{version:1,favorites:{GAME:exactSlugs(f.GAME),REAL:exactSlugs(f.REAL)},workspace:{lists:parsed.lists,squads:parseSquads(parsed.squads),searches:parsed.searches},comparisons,preferences}
}

/** Explicit import: union references; clone conflicting IDs; keep remote preferences.
 * Caller supplies deterministic copy IDs. Capacity conflicts abort the whole import. */
export function importPersonalDocument(remote:PersonalDocument,local:PersonalDocument,copyId:(kind:string,value:unknown)=>string) {
  const merged=emptyPersonalDocument(),conflicts:string[]=[]
  for(const context of ['GAME','REAL'] as const)merged.favorites[context]=[...new Set([...remote.favorites[context],...local.favorites[context]])]
  const combine=<T extends {id:string}>(kind:string,a:T[],b:T[])=>{
    const rows=new Map(a.map(x=>[x.id,x]))
    for(const row of b){const current=rows.get(row.id);if(!current){rows.set(row.id,row);continue}if(JSON.stringify(current)===JSON.stringify(row))continue
      const clone={...row,id:copyId(kind,row)};if(!rows.has(clone.id))rows.set(clone.id,clone);conflicts.push(kind)
    }return [...rows.values()]
  }
  merged.workspace={lists:combine('list',remote.workspace.lists,local.workspace.lists),squads:combine('squad',remote.workspace.squads,local.workspace.squads),searches:combine('search',remote.workspace.searches,local.workspace.searches)}
  merged.comparisons=combine('comparison',remote.comparisons,local.comparisons)
  merged.preferences={...local.preferences,...remote.preferences}
  return{document:personalDocument(merged),conflicts}
}
