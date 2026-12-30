import CompetitionIdentity, { CompetitionName } from './CompetitionIdentity'
import { t, localizedHref, type Locale, type LocaleProps } from "../../lib/i18n"

import Link from "next/link"
import ClubBadge from "./ClubBadge"
import PlayerCard from "./PlayerCard"
import type { Player } from "../../types/player"
import { displayCountry } from "../../lib/directoryCatalogParams"
import { nationalityHref } from "../../lib/connectedNavigation"
import { displayNationality } from "../../lib/i18n/countries"
import { CLUB_SORTS } from "../../lib/directoryCatalogParams"
import { clubText } from "../../lib/i18n/clubExperience"
import type { ClubRating } from "../../lib/clubRating"
import LeagueLogo from "./LeagueLogo"
import type { AssetReference } from "../../lib/assetPipeline"
import type { ReactNode } from "react"
import ClubStars from './ClubStars'
import {fc27ClubGameData} from '../../lib/fc27ClubGameData'
export { default as DirectoryPagination } from "./CatalogPagination"

export function DirectoryNav({ locale = "pt", children }: LocaleProps & { children?: ReactNode } = {}) {
  return <nav className="directoryNav" aria-label={t(locale, "Catálogo FutScout")}>
    <Link href={localizedHref(locale, "/")} prefetch={false}>{t(locale, "← Início")}</Link>
    {children}
  </nav>
}

export function DirectorySearch({ locale = "pt", action, search, league, leagues, sort, membershipContext, country, countries, showSort = false }: { locale?: Locale;
  showSort?: boolean
  sort?: string
  membershipContext?: "GAME" | "REAL"
  action: string; search?: string; league?: string
  leagues?: { id: string; name: string; slug: string }[]
  country?: string; countries?: string[]
}) {
  return <form action={action} method="get" className="directoryFilters">
    {membershipContext && <input type="hidden" name="membershipContext" value={membershipContext} />}
    <label>{t(locale, "Buscar por nome")}{" "}<input name="search" type="search" defaultValue={search ?? ""} maxLength={200} placeholder={t(locale, "Digite um nome")} />
    </label>
    {leagues && <label>{t(locale, "Liga")}{" "}<select name="league" defaultValue={league ?? ""}>
        <option value="">{t(locale, "Todas as ligas")}</option>
        {league && !leagues.some((item) => item.slug === league) &&
          <option value={league}>{t(locale, "Liga não encontrada")}</option>}
        {leagues.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
      </select>
    </label>}
    {countries && <label>{locale === 'pt' ? 'País do clube' : 'Club country'}<select name="country" defaultValue={country ?? ''}><option value="">{locale === 'pt' ? 'Todos os países' : 'All countries'}</option>{country&&!countries.includes(country)&&<option value={country}>{locale==='pt'?'País não encontrado':'Country not found'}</option>}{countries.map(value=><option key={value} value={value}>{displayNationality(value,locale)}</option>)}</select></label>}
    {(leagues || showSort) && <label>{clubText(locale, "sort")}<select name="sort" defaultValue={sort ?? "name-asc"}>
      {CLUB_SORTS.map(value => <option key={value} value={value}>{value==='best' ? (locale==='pt'?'Estrelas GAME ↓':'GAME stars ↓') : clubText(locale, value)}</option>)}
    </select></label>}
    <button className="uiButton uiButtonPrimary" type="submit">{t(locale, "Buscar")}</button>
    <Link href={membershipContext ? `${action}?membershipContext=${membershipContext}` : action} className="uiButton uiButtonSecondary" prefetch={false}>{t(locale, "Limpar filtros")}</Link>
  </form>
}

export function DirectoryBadge({ locale = "pt", name, asset }: { locale?: Locale; name: string; asset?: AssetReference | null }) {
  return <ClubBadge locale={locale} asset={asset} name={name} size="large" className="directoryBadge" />
}

export function ClubCard({ locale = "pt", club, membershipContext }: { locale?: Locale; membershipContext?: "GAME" | "REAL"; club: {
  name: string; slug: string; imageUrl: string | null; asset?: AssetReference | null
  league: { id?: string; name: string; asset?: AssetReference | null }; _count: { players: number }
  rating?: ClubRating
  externalId?: string | null
} }) {
  return <Link href={localizedHref(locale, `/clubes/${encodeURIComponent(club.slug)}${membershipContext ? "?membershipContext=" + membershipContext : ""}`)} className="directoryCard" prefetch={false}>
    <DirectoryBadge locale={locale} name={club.name} asset={club.asset} />
    <h3>{club.name}</h3>
    <p className="directoryCardLeague"><CompetitionIdentity locale={locale} name={club.league.name} asset={club.league.asset}/></p>
    <span>{club._count.players} {t(locale, "jogadores cadastrados")}</span>
    <div className="clubCardRating"><ClubStars locale={locale} value={fc27ClubGameData(club.externalId).stars}/></div>
  </Link>
}

export function LeagueCard({ locale = "pt", league, membershipContext, href }: { locale?: Locale; membershipContext?: "GAME" | "REAL"; href?: string; league: {
  id?: string; name: string; slug: string; country: string; logoUrl?: string | null; asset?: AssetReference | null; _count: { clubs: number }
  categoryLabel?: string
} }) {
  const country = displayCountry(league.country)
  const countryHref = nationalityHref(locale, country, membershipContext)
  return <article className="directoryCard directoryLeagueCard">
    <LeagueLogo locale={locale} name={league.name} logoUrl={league.logoUrl} asset={league.asset} size="medium" />
    <h3><Link className="directoryLeagueLink" href={href ?? localizedHref(locale, `/ligas/${encodeURIComponent(league.slug)}${membershipContext ? "?membershipContext=" + membershipContext : ""}`)} prefetch={false}><CompetitionName>{league.name}</CompetitionName></Link></h3>
    {league.categoryLabel && <p>{league.categoryLabel}</p>}
    {country && <p>{countryHref ? <Link className="countryNavigationLink" href={countryHref} prefetch={false}>{displayNationality(country, locale)}</Link> : displayNationality(country, locale)}</p>}
    <span>{league._count.clubs} {t(locale, "clubes cadastrados")}</span>
  </article>
}

export function DirectoryPlayers({ locale = "pt", players, empty, catalog }: { locale?: Locale; players: Player[]; empty: string; catalog?: string }) {
  if (!players.length) return <p className="playersEmpty">{empty}</p>
  return <div className="playersPageGrid">
    {players.map((player) => <PlayerCard locale={locale} key={player.id} {...player} catalogContext={catalog} club={player.club?.name ?? null} clubSlug={player.club?.slug} clubAsset={player.club?.asset} />)}
  </div>
}
