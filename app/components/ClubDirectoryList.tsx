import CompetitionIdentity from './CompetitionIdentity'
import Link from 'next/link'
import type {getClubs} from '../../services/clubService'
import {localizedHref,type Locale} from '../../lib/i18n'
import ClubBadge from './ClubBadge'
import CountryFlag from './CountryFlag'
import ClubStars from './ClubStars'

export default function ClubDirectoryList({clubs,locale,context,countries}:{clubs:Awaited<ReturnType<typeof getClubs>>['clubs'];locale:Locale;context:'GAME'|'REAL';countries:ReadonlyMap<string,string|null>}){
  const pt=locale==='pt'
  return <table className="catalogTable clubDirectoryTable"><thead><tr>{[pt?'Clube':'Club',pt?'Liga':'League',pt?'País':'Country',pt?'Jogadores':'Players',pt?'Estrelas GAME':'GAME stars'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{clubs.map(club=><tr key={club.id}><th scope="row"><Link className="catalogRowIdentity" prefetch={false} href={localizedHref(locale,`/clubes/${encodeURIComponent(club.slug)}?membershipContext=${context}`)}><ClubBadge locale={locale} name={club.name} asset={club.asset} size="small"/>{club.name}</Link></th>
      <td><span className="directoryCardLeague"><CompetitionIdentity locale={locale} name={club.league.name} asset={club.league.asset} href={localizedHref(locale,`/ligas/${encodeURIComponent(club.league.slug)}?membershipContext=${context}`)}/></span></td>
      <td>{countries.get(club.id)?<CountryFlag locale={locale} country={countries.get(club.id)!}/>: '—'}</td><td>{club._count.players}</td><td><ClubStars locale={locale} value={club.game.stars}/></td></tr>)}</tbody></table>
}
