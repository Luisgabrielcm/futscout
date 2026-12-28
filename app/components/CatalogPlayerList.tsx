import 'server-only'
import Link from 'next/link'
import type { Player } from '../../types/player'
import type { Locale } from '../../lib/i18n'
import { playerCardEconomics } from '../../lib/playerCardEconomics'
import { playerProfileHref, entityHref, leagueClubsHref, relatedPlayersHref } from '../../lib/connectedNavigation'
import { playerCatalogQuery, type GetPlayersParams, type PlayerSort } from '../../lib/playerCatalogParams'
import { displayPosition } from '../../lib/i18n/presentation'
import PlayerImage from './PlayerImage'
import PlayerActions from './PlayerActions'
import CountryFlag from './CountryFlag'
import ClubBadge from './ClubBadge'
import LeagueLogo from './LeagueLogo'

export default function CatalogPlayerList({ players, locale, applied, sortHref }: { players: Player[]; locale: Locale; applied: GetPlayersParams; sortHref?: (sort:PlayerSort)=>string }) {
  const pt = locale === 'pt', query = playerCatalogQuery(applied)
  const headings: [string, string, PlayerSort?][] = [
    ['position', pt ? 'Posição' : 'Position'], ['age', pt ? 'Idade' : 'Age', 'age-asc'],
    ['nationality', pt ? 'Nacionalidade' : 'Nationality'], ['club', pt ? 'Clube' : 'Club'], ['league', pt ? 'Liga' : 'League'],
    ['overall', 'OVR EA', 'overall-desc'], ['potential', pt ? 'Potencial' : 'Potential', 'potential-desc'],
    ['market', pt ? 'Valor de mercado' : 'Market value', 'value-desc'], ['salary', pt ? 'Salário semanal' : 'Weekly salary', 'wage-desc'],
    ['contract', pt ? 'Contrato' : 'Contract', 'contract-asc'],
  ]
  return <table className="catalogTable"><thead><tr><th scope="col">{pt ? 'Jogador' : 'Player'}</th>
    {headings.map(([column, label, sort]) => <th scope="col" key={column} data-column={column} aria-sort={sort && applied.sort?.split('-')[0] === sort.split('-')[0] ? applied.sort.endsWith('asc') ? 'ascending' : 'descending' : undefined}>
      {sort ? <Link prefetch={false} href={sortHref ? sortHref(applied.sort === sort ? sort.replace(/asc|desc$/, sort.endsWith('asc') ? 'desc' : 'asc') as PlayerSort : sort) : relatedPlayersHref(locale, { ...applied, page: 1,
        sort: applied.sort === sort ? sort.replace(/asc|desc$/, sort.endsWith('asc') ? 'desc' : 'asc') as PlayerSort : sort })}>{label}</Link> : label}</th>)}
    <th scope="col">{pt ? 'Ações' : 'Actions'}</th></tr></thead><tbody>
    {players.map(p => {
      const economic = playerCardEconomics(p, locale), context = p.transferContext ?? 'GAME'
      const href = playerProfileHref(locale, p.slug, query, context === 'REAL' ? 'real' : 'ea')
      const club = !economic.zeroGameEconomics && p.club?.name ? entityHref(locale, 'clubes', p.club.slug) : null
      const league = !economic.zeroGameEconomics && p.league ? leagueClubsHref(locale, p.leagueSlug, context) : null
      return <tr key={p.id}><th scope="row"><Link className="catalogRowIdentity" href={href} prefetch={false} data-growth-event="profile_open">
        <PlayerImage locale={locale} src={p.image} alt={p.name} /><span>{p.name}</span></Link></th>
        <td data-column="position">{[...new Set([p.position, ...p.secondaryPositions])].map(position => <Link key={position} prefetch={false}
          href={relatedPlayersHref(locale, { position, membershipContext: context })}>{displayPosition(position, locale)} </Link>)}</td>
        <td data-column="age">{p.age ?? '—'}</td><td data-column="nationality"><CountryFlag locale={locale} country={p.nationality} navigation={context} game={context === 'GAME'} /></td>
        <td data-column="club">{club ? <Link href={`${club}?membershipContext=${context}&economicContext=${context}&tab=squad`} prefetch={false}><ClubBadge locale={locale} name={p.club!.name} asset={p.club?.asset} src={p.club?.imageUrl} size="small" />{p.club!.name}</Link>
          : economic.freeAgent ? (pt ? 'Agente livre' : 'Free agent') : p.club?.name ?? '—'}</td>
        <td data-column="league">{league ? <Link href={league} prefetch={false}><LeagueLogo locale={locale} name={p.league!} asset={p.leagueAsset} logoUrl={p.leagueLogoUrl} size="small" />{p.league}</Link> : p.league ?? '—'}</td>
        <td data-column="overall">{p.baseOverall}</td><td data-column="potential">{p.potential ?? '—'}</td>
        <td data-column="market">{economic.market}</td><td data-column="salary">{economic.salary}</td>
        <td data-column="contract">{p.careerEconomicCells?.contract?.value ?? '—'}</td>
        <td><PlayerActions locale={locale} slug={p.slug} name={p.name} showLists={false} /></td></tr>
    })}</tbody></table>
}
