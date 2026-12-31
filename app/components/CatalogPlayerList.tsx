import CompetitionIdentity from './CompetitionIdentity'
import 'server-only'
import Link from 'next/link'
import type { CollectionPlayer } from '../../lib/playerCollection'
import type { Locale } from '../../lib/i18n'
import { playerCardEconomics } from '../../lib/playerCardEconomics'
import { playerProfileHref, entityHref, leagueClubsHref, relatedPlayersHref } from '../../lib/connectedNavigation'
import { playerCatalogQuery, parsePlayerCatalogParams, type GetPlayersParams, type PlayerSort } from '../../lib/playerCatalogParams'
import { displayPosition } from '../../lib/i18n/presentation'
import { profilePositionFamily } from '../../lib/profileRating'
import PlayerImage from './PlayerImage'
import PlayerActions from './PlayerActions'
import CountryFlag from './CountryFlag'
import ClubBadge from './ClubBadge'
import { catalogFavoriteList, withFavoriteList } from '../../lib/favoriteListNavigation'

export default function CatalogPlayerList({ players, locale, applied, sortHref, catalogContext, sortable = true, comparisonHref, comparisonReplacement }: { players: CollectionPlayer[]; locale: Locale; applied: GetPlayersParams; sortHref?: (sort:PlayerSort)=>string; catalogContext?: string; sortable?: boolean; comparisonHref?: (player: CollectionPlayer) => string | null | undefined; comparisonReplacement?: string }) {
  const pt = locale === 'pt', query = withFavoriteList(catalogContext ?? playerCatalogQuery(applied), catalogFavoriteList(catalogContext, applied.membershipContext ?? 'GAME'))
  const headings: [string, string, PlayerSort][] = [
    ['position', pt ? 'Posição' : 'Position', 'position-desc'], ['age', pt ? 'Idade' : 'Age', 'age-desc'],
    ['nationality', pt ? 'Nacionalidade' : 'Nationality', 'nationality-desc'], ['club', pt ? 'Clube' : 'Club', 'club-desc'], ['league', pt ? 'Liga' : 'League', 'league-desc'],
    ['overall', 'OVR EA', 'overall-desc'], ['potential', pt ? 'Potencial' : 'Potential', 'potential-desc'],
    ['market', pt ? 'Valor de mercado' : 'Market value', 'value-desc'], ['salary', pt ? 'Salário semanal' : 'Weekly salary', 'wage-desc'],
    ['contract', pt ? 'Contrato' : 'Contract', 'contract-desc'],
  ]
  const currentSort = applied.sort ?? 'overall-desc'
  const sortedHref = (sort: PlayerSort) => {
    const nextSort = currentSort === sort ? sort.replace(/asc|desc$/, sort.endsWith('asc') ? 'desc' : 'asc') as PlayerSort : sort
    return sortHref ? sortHref(nextSort) : relatedPlayersHref(locale, { ...applied, page: 1, sort: nextSort }, query)
  }
  return <table className="catalogTable"><thead><tr><th scope="col" aria-sort={sortable && currentSort.startsWith('name-') ? currentSort.endsWith('asc') ? 'ascending' : 'descending' : undefined}>{sortable ? <Link prefetch={false} href={sortedHref('name-desc')}>{pt ? 'Jogador' : 'Player'}</Link> : pt ? 'Jogador' : 'Player'}</th>
    {headings.map(([column, label, sort]) => <th scope="col" key={column} data-column={column} aria-sort={sortable && currentSort.split('-')[0] === sort.split('-')[0] ? currentSort.endsWith('asc') ? 'ascending' : 'descending' : undefined}>
      {sortable ? <Link prefetch={false} href={sortedHref(sort)}>{label}</Link> : label}</th>)}
    <th scope="col">{pt ? 'Ações' : 'Actions'}</th></tr></thead><tbody>
    {players.map(p => {
      const economic = playerCardEconomics(p, locale), context = p.transferContext ?? 'GAME'
      const href = playerProfileHref(locale, p.slug, query, context === 'REAL' ? 'real' : 'ea')
      const club = !economic.zeroGameEconomics && p.club?.name ? entityHref(locale, 'clubes', p.club.slug) : null
      const league = !economic.zeroGameEconomics && p.league ? leagueClubsHref(locale, p.leagueSlug, context) : null
      return <tr key={p.id}><th scope="row"><Link className="catalogRowIdentity" href={href} prefetch={false} data-growth-event="profile_open">
        <PlayerImage locale={locale} src={p.image} alt={p.name} /><span>{p.name}</span></Link></th>
        <td data-column="position">{[...new Set([p.position, ...(p.secondaryPositions ?? []), ...(p.secondaryPosition ? [p.secondaryPosition] : [])])].map(position => <Link key={position} prefetch={false} className="positionText" data-position-family={profilePositionFamily(position)}
          href={relatedPlayersHref(locale, { position: parsePlayerCatalogParams({ position }).position, membershipContext: context }, query)}>{displayPosition(position, locale)} </Link>)}</td>
        <td data-column="age">{p.age ?? '—'}</td><td data-column="nationality"><CountryFlag locale={locale} country={p.nationality ?? null} navigation={context} game={context === 'GAME'} /></td>
        <td data-column="club">{club ? <Link href={`${club}?membershipContext=${context}&economicContext=${context}&tab=squad`} prefetch={false}><ClubBadge locale={locale} name={p.club!.name} asset={p.club?.asset} src={p.club?.imageUrl} size="small" />{p.club!.name}</Link>
          : economic.freeAgent ? (pt ? 'Agente livre' : 'Free agent') : p.club?.name ?? '—'}</td>
        <td data-column="league">{league ? <Link href={league} prefetch={false}><CompetitionIdentity locale={locale} name={p.league!} asset={p.leagueAsset} logoUrl={p.leagueLogoUrl}/></Link> : p.league ?? '—'}</td>
        <td data-column="overall">{p.baseOverall}</td><td data-column="potential">{p.potential ?? '—'}</td>
        <td data-column="market">{economic.market}</td><td data-column="salary">{economic.salary}</td>
        <td data-column="contract">{p.careerEconomicCells?.contract?.value ?? '—'}</td>
        <td><PlayerActions locale={locale} slug={p.slug} name={p.name} showLists={false} favoriteListId={catalogFavoriteList(query, context)} comparisonHref={comparisonHref?.(p)} comparisonReplacement={comparisonReplacement} /></td></tr>
    })}</tbody></table>
}
