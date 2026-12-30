import 'server-only'
import {getSearchEntities} from './searchEntities.server'
import {getPlayers,resolvePlayerSearchParams} from './playerService'
import {getCountries} from './countryService'
import {GLOBAL_SEARCH_VERSION,globalSearchTarget,planGlobalSearch,searchEntityMatches,entityIntentMatches,requestsEntityPlayers,searchRelevance,searchTokens,normalizeSearch} from '../lib/globalSearch'
import {nationalitySearchAliases} from '../lib/nationalitySearch'
import {parsePlayerCatalogParams,playerCatalogQuery} from '../lib/playerCatalogParams'
import {directoryHref} from '../lib/directoryCatalogParams'
import {localizedHref,type Locale} from '../lib/i18n'
import {displayNationality} from '../lib/i18n/countries'
import {projectPublicRead} from './publicReadProjection.server'
import {getBrandAssetsForEntities} from './brandAssetReadService'
import {resolveAssetSource} from '../lib/assetPipeline'
import {catalogFavoriteList,withFavoriteList} from '../lib/favoriteListNavigation'

export type GlobalSuggestion={kind:'clubs'|'leagues'|'countries'|'players'|'search';label:string;href:string;image?:string}
const appliedParams=(catalog:string,context:'GAME'|'REAL')=>({...parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(catalog))),membershipContext:context,economicContext:undefined,page:1} as const)
const catalogQuery=(params:Parameters<typeof playerCatalogQuery>[0],catalog:string,context:'GAME'|'REAL')=>withFavoriteList(playerCatalogQuery(params),catalogFavoriteList(catalog,context))
export async function globalSearchHref(query:string,locale:Locale,context:'GAME'|'REAL',catalog='',purpose:'global'|'players'='global'){
 const entities=await getSearchEntities(context,locale),plan=planGlobalSearch(query)
 const discoverable={clubs:entities.clubs.filter(c=>c.discoverable),leagues:entities.leagues.filter(l=>l.discoverable)}
 const target=globalSearchTarget(query,discoverable)
 if(purpose==='global'&&target.area!=='jogadores')return directoryHref(localizedHref(locale,'/'+target.area),{...target.filters,membershipContext:context})
 const params=await resolvePlayerSearchParams({...appliedParams(catalog,context),search:query,searchKind:undefined,
   ...(new URLSearchParams(catalog).has('sort')?{}:{sort:undefined})})
 // Confederations describe associations; they never become player nationalities.
 if(purpose==='global'&&!plan.structured&&['uefa','conmebol','concacaf','caf','afc','ofc'].includes(normalizeSearch(query)))return localizedHref(locale,'/confederacoes/'+normalizeSearch(query))+'?membershipContext='+context
 return localizedHref(locale,'/jogadores')+'?'+catalogQuery(params,catalog,context)
}

export function getGlobalSearchSuggestions(query:string,locale:Locale,context:'GAME'|'REAL',catalog='',purpose:'global'|'players'='global',page=1){
 return projectPublicRead('search:suggestions',[GLOBAL_SEARCH_VERSION,query,locale,context,catalog,purpose,page],async()=>{
  const [entities,countries]=await Promise.all([getSearchEntities(context,locale),getCountries()])
  const plan=planGlobalSearch(query),term=plan.remainder||query,items:GlobalSuggestion[]=[]
  const clubMatches=plan.literal?[]:searchEntityMatches(entities.clubs.filter(c=>c.discoverable),term)
  const leagueMatches=plan.literal?[]:searchEntityMatches(entities.leagues.filter(l=>l.discoverable),term)
  const selectedClubs=clubMatches.slice((page-1)*4,page*4),selectedLeagues=leagueMatches.slice((page-1)*3,page*3)
  const assets=selectedClubs.length||selectedLeagues.length?await getBrandAssetsForEntities({context,clubIds:selectedClubs.map(c=>c.id),leagueIds:selectedLeagues.map(l=>l.id)}):null
  for(const club of selectedClubs)items.push({kind:'clubs',label:club.name,href:localizedHref(locale,'/clubes/'+club.slug)+'?membershipContext='+context,
   ...(assets?.clubs.get(club.id)?{image:resolveAssetSource(assets.clubs.get(club.id)!,'club')??undefined}:{})})
  for(const league of selectedLeagues)items.push({kind:'leagues',label:league.name,href:localizedHref(locale,'/ligas/'+league.slug)+'?membershipContext='+context,
   ...(assets?.leagues.get(league.id)?{image:resolveAssetSource(assets.leagues.get(league.id)!,'league')??undefined}:{})})
  const aliases=new Set(nationalitySearchAliases(query).map(normalizeSearch))
  const countryMatches=countries.filter(country=>country.nationalities.some(n=>aliases.has(normalizeSearch(n)))||searchRelevance(displayNationality(country.name,locale),query)>0)
  for(const country of countryMatches.slice((page-1)*3,page*3))items.push({kind:'countries',label:displayNationality(country.name,locale),href:localizedHref(locale,'/jogadores')+'?'+catalogQuery({...appliedParams(catalog,context),nationality:country.name,search:undefined,searchKind:undefined},catalog,context)})
  // No economic scan or whole-catalog payload on typing. Structured clauses and
  // entity queries offer their ready-to-submit filter; only names need a page.
  const shortPosition=!!plan.filters.position&&Object.keys(plan.filters).length===1&&!plan.remainder&&searchTokens(query).length===1
  if(!entityIntentMatches(clubMatches,term).length&&!entityIntentMatches(leagueMatches,term).length&&!requestsEntityPlayers(query)&&(!plan.structured||shortPosition)&&normalizeSearch(query).length>=(shortPosition?2:3)){
   const result=await getPlayers({...appliedParams(catalog,context),search:plan.literal?query:plan.remainder||query,searchKind:plan.literal?undefined:'name',sort:'relevance',pageSize:4},{publicSearch:true,locale,skipEconomics:true})
   for(const player of result.players)items.push({kind:'players',label:player.name,href:localizedHref(locale,'/jogadores/'+player.slug)+(context==='REAL'?'/vida-real':'')+'?catalog='+encodeURIComponent(catalogQuery({...appliedParams(catalog,context),search:plan.literal?query:plan.remainder||query,searchKind:'name'},catalog,context))})
  }
  const href=await globalSearchHref(query,locale,context,catalog,purpose)
  if(clubMatches.length)items.push({kind:'search',label:(locale==='en'?'Players from ':'Jogadores do ')+term,href:await globalSearchHref('jogadores do '+term,locale,context,catalog,'players')})
  items.push({kind:'search',label:(locale==='en'?'All results for ':'Todos os resultados para ')+query,href})
  return{items:items.slice(0,16),href,page,totalPages:Math.max(1,Math.ceil(clubMatches.length/4),Math.ceil(leagueMatches.length/3),Math.ceil(countryMatches.length/3))}
 })
}
