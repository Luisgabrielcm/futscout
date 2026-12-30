import type {Player} from '../../types/player'
import type {ReactNode} from 'react'
import type {Locale} from '../../lib/i18n'
import type {GetPlayersParams} from '../../lib/playerCatalogParams'
import {clubRosterGroups} from '../../lib/clubRosterGroups'
import CatalogViews from './CatalogViews'
import CatalogPlayerList from './CatalogPlayerList'
import {SquadCards} from './ClubExperience'
import {clubText} from '../../lib/i18n/clubExperience'

export default function ClubSquad({players,locale,roles,applied,catalog,path}:{players:Player[];locale:Locale;roles:{starters:readonly string[];substitutes:readonly string[]};applied:GetPlayersParams;catalog:string;path:string}){
  const groups=clubRosterGroups(players,roles).filter(group=>group.players.length)
  if(!groups.length)return <p className="playersEmpty">{clubText(locale,'empty')}</p>
  const labels=locale==='pt'?{starters:'Titulares confirmados',substitutes:'Reservas confirmados',remaining:'Demais jogadores'}:{starters:'Confirmed starters',substitutes:'Confirmed substitutes',remaining:'Remaining players'}
  const section=(key:keyof typeof labels,content:ReactNode)=><section key={key} className="clubRosterGroup" aria-label={labels[key]}><h3>{labels[key]}</h3>{content}</section>
  return <CatalogViews locale={locale} grouped cards={<>{groups.map(group=>section(group.key,<SquadCards locale={locale} players={group.players} catalog={catalog}/>))}</>}
    list={<>{groups.map(group=>section(group.key,<CatalogPlayerList locale={locale} players={group.players} catalogContext={catalog} applied={{...applied,currentClub:new URLSearchParams(catalog).get('currentClub')??applied.currentClub}} sortHref={sort=>{
      const query=new URLSearchParams(catalog);query.set('tab','squad');query.set('sort',sort);query.delete('page');return `${path}?${query}`
    }}/>))}</>}/>
}
