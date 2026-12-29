import 'server-only'
import {prisma} from '../lib/prisma'
import {projectPublicRead} from './publicReadProjection.server'
import {readCatalogueQuery} from '../lib/prismaReadOnly'
import {selectedEaCatalog} from '../lib/selectedEaCatalog.server'
import {eligibleEaDirectoryLeagues,eligibleEaDirectoryClubGroups,directoryClubGroupText} from '../lib/eaLeagueDirectory'
import {gamePublicClubGroups} from '../lib/gamePublicClubDirectory'
import {displayCatalogueClubName} from '../lib/sharedCatalogueVisuals'
import {catalogueClubAliasEntries} from '../lib/catalogueClubSearch.server'
import {GLOBAL_SEARCH_VERSION} from '../lib/globalSearch'

/** Only compact entity metadata, once per source/version. Never player profiles.
 * Presence and roster membership are distinct: visually licensed clubs with no
 * players remain discoverable; filtering their players can legitimately return 0.
 */
export function getSearchEntities(context:'GAME'|'REAL',locale:'pt'|'en'='pt'){
 return projectPublicRead('search:entities',[GLOBAL_SEARCH_VERSION,context,locale],async()=>{
  const selection=selectedEaCatalog(),nativeLeagues=eligibleEaDirectoryLeagues(selection),groups=eligibleEaDirectoryClubGroups(selection)
  const present=new Set(gamePublicClubGroups(selection).flatMap(group=>[...group.clubEaIds]))
  const nativeNames=new Map(nativeLeagues.map(row=>[row.id,row.name]))
  const [clubs,leagues]=await readCatalogueQuery(()=>Promise.all([
   prisma.club.findMany({where:{eaImportVisibility:'PUBLIC'},select:{id:true,externalId:true,name:true,slug:true,league:{select:{slug:true}}},orderBy:{id:'asc'}}),
   prisma.league.findMany({select:{id:true,name:true,slug:true},orderBy:{id:'asc'}}),
  ]))
  const aliases=new Map<string,string[]>()
  for(const row of catalogueClubAliasEntries()){const names=aliases.get(row.id)??[];names.push(row.name);aliases.set(row.id,names)}
  return{clubs:clubs.map(club=>({id:club.id,name:displayCatalogueClubName(club),aliases:[club.name,...(aliases.get(club.id)??[]),...(club.externalId==='278'?['AEK Atenas','AEK Athens']:[])],slug:club.slug,league:club.league.slug,discoverable:!!club.externalId&&present.has(club.externalId)})),
   leagues:[...leagues.map(league=>({...league,name:context==='GAME'?nativeNames.get(league.id)??league.name:league.name,aliases:[league.name,...(nativeNames.get(league.id)?[nativeNames.get(league.id)!]:[])],discoverable:nativeNames.has(league.id)})),
    ...groups.map(group=>({id:group.id,slug:group.slug,name:directoryClubGroupText(group,locale).name,aliases:['pt','en'].map(l=>directoryClubGroupText(group,l as 'pt'|'en').name),discoverable:true}))]}
 })
}
