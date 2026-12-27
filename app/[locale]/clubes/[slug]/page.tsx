import {clubRealUnavailableText,clubRealApplicability} from '../../../../lib/clubRealAvailability'
import { t, localizedHref } from "../../../../lib/i18n"
import { requireLocale } from "../../../../lib/i18n/server"
import { localizedMetadata } from "../../../../lib/i18n/metadata"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getClubBySlug, getClubPlayers, getClubRatings, getClubOverviewRoster } from "../../../../services/clubService"
import { getLatestOfficialClubLineup } from "../../../../services/officialLineupService"
import { parsePlayerCatalogParams, playerCatalogQuery } from "../../../../lib/playerCatalogParams"
import { clubText, CLUB_TABS, SQUAD_SORTS, resolveClubTab } from "../../../../lib/i18n/clubExperience"
import { directoryHref } from "../../../../lib/directoryCatalogParams"
import { ClubRatingPanel, ClubPitch, SquadSort, SquadList } from "../../../components/ClubExperience"
import type { CatalogSearchParams } from "../../../../lib/playerCatalogParams"
import { DirectoryBadge, DirectoryNav, DirectoryPagination } from "../../../components/DirectoryCatalog"
import LeagueLogo from "../../../components/LeagueLogo"
import CountryFlag from "../../../components/CountryFlag"
import {getClubCountry} from "../../../../services/clubCountryRead.server"
import { ClubLeagueLabel } from "../../../components/ClubLeagueLabel"
import { getClubRealCompetitions } from "../../../../services/clubRealSeasonRead.server"
import { ClubCompetitionSelector, ClubSelectedCompetition, ClubAggregateCalendar } from "../../../components/ClubMultiCompetition"
import {getClubTrophies} from '../../../../services/clubTrophyRead.server'
import {ClubTrophies} from '../../../components/ClubTrophies'

type Props = { params: Promise<{ slug: string; locale?: string }>; searchParams: Promise<CatalogSearchParams> }

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const locale = requireLocale((await params).locale ?? "pt")
  const club = await getClubBySlug((await params).slug)
  if (!club) return localizedMetadata(locale, `/clubes/${encodeURIComponent((await params).slug)}`, t(locale, "Clube não encontrado"), true)
  return localizedMetadata(locale, `/clubes/${encodeURIComponent(club.slug)}`, t(locale, "clubDetailTitle", { name: club.name }))
}

export default async function ClubPage({ params, searchParams }: Props) {
  const locale = requireLocale((await params).locale ?? "pt")
  // Check existence before rendering; no inherited loading boundary/soft 404.
  const query = await searchParams
  const parsed = parsePlayerCatalogParams(query)
  const context = parsed.membershipContext
  const club = await getClubBySlug((await params).slug, context)
  if (!club) notFound()
  const tab = resolveClubTab(query.tab)
  const filters = { membershipContext: context, economicContext: context, search: parsed.search, page: parsed.page, sort: SQUAD_SORTS.find(value => value === parsed.sort) ?? "overall-desc" as const }
  const roster = tab === "squad" ? await getClubPlayers(club.id, filters, locale) : null
  const overview = tab === "overview" ? await Promise.all([getClubOverviewRoster(club.id, locale, context), getClubRatings([{ id: club.id, total: club._count.players }], context), getClubCountry(club)]) : null
  const path = localizedHref(locale, `/clubes/${encodeURIComponent(club.slug)}`)
  const contextSuffix = context ? `&membershipContext=${context}` : ""
  const officialLineup = overview && context !== "REAL" ? await getLatestOfficialClubLineup(club.id) : null
  const real = tab === "standings" || tab === "fixtures" ? await getClubRealCompetitions(club.league.id, club.id, club.apiFootballId, context) : {primary:null,competitions:[]}
  const trophies=tab==='trophies'?await getClubTrophies(club.id):null
  const noRealCompetition=clubRealApplicability(club)==='GAME_ONLY_NO_REAL_COMPETITION'
  const competition=real.primary
  const rawCompetition=Array.isArray(query.competition)?query.competition[0]:query.competition
  const selected=rawCompetition===undefined?real.competitions[0]:real.competitions.find(c=>String(c.providerLeagueId)===rawCompetition)
  const displayedLeague = competition?.league ?? club.league
  return <main className="playersPage directoryPage clubProfilePage">
    <DirectoryNav locale={locale} />
    <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}><Link href={directoryHref(localizedHref(locale, "/clubes"), { membershipContext: context })} className="backButton">{t(locale, "← Todos os clubes")}</Link><span aria-hidden="true">›</span><span aria-current="page">{club.name}</span></nav>
    <header className="playersPageHeader directoryHeader clubProfileHero">
      <DirectoryBadge locale={locale} name={club.name} asset={club.asset} />
      <div><span className="sectionEyebrow">FUTSCOUT · {clubText(locale, "squad")}</span><h1>{club.name}</h1>
        <p>{(tab === "standings" || tab === "fixtures") && !competition ? (noRealCompetition ? (locale === "pt" ? "Sem competição Real aplicável" : "No applicable real-world competition") : (locale === "pt" ? "Liga Real ainda não disponível" : "Real league not yet available")) : <ClubLeagueLabel href={competition?.hasCatalogLeague === false ? null : localizedHref(locale, `/ligas/${encodeURIComponent(displayedLeague.slug)}${context ? "?membershipContext=" + context : ""}`)}><LeagueLogo locale={locale} name={displayedLeague.name} asset={displayedLeague.asset} size="small" /><span>{displayedLeague.name}</span></ClubLeagueLabel>}</p>
        <p>{club._count.players} {t(locale, "jogadores cadastrados")}</p>
      </div>
    </header>
    {overview && <ClubRatingPanel locale={locale} rating={overview[1].get(club.id)!} eaTeamId={context === "REAL" ? null : club.externalId} />}
    <nav className="clubTabs" aria-label={t(locale, "Clubes")}>{CLUB_TABS.map(value => <Link key={value}
      prefetch={false} aria-current={tab === value ? "page" : undefined} href={`${path}?tab=${value}${contextSuffix}`}>{clubText(locale, value)}{value !== "overview" && value !== "squad" && value !== "standings" && value !== "fixtures" && value !== 'trophies' && <span className="tabUpcoming" aria-hidden="true">·</span>}</Link>)}</nav>
    {overview && <ClubPitch locale={locale} players={overview[0]} catalog={playerCatalogQuery({ membershipContext: context, economicContext: context, currentClub: club.id })} officialLineup={officialLineup} squadHref={`${path}?tab=squad${contextSuffix}`} information={<section className="clubInfoPanel">
      <h2>{clubText(locale, "information")}</h2><dl>
        <div><dt>{clubText(locale, "name")}</dt><dd>{club.name}</dd></div>
        <div><dt>{clubText(locale, "league")}</dt><dd><Link className="entityLeagueLink" href={localizedHref(locale, `/ligas/${encodeURIComponent(club.league.slug)}`)}><LeagueLogo locale={locale} name={club.league.name} asset={club.league.asset} size="small" /><span>{club.league.name}</span></Link></dd></div>
        <div><dt>{clubText(locale, "country")}</dt><dd>{overview[2].country ? <CountryFlag locale={locale} country={overview[2].country} /> : "—"}</dd></div>
        <div><dt>{clubText(locale, "registered")}</dt><dd>{club._count.players}</dd></div>
      </dl>
    </section>} />}
    {roster && <section className="directorySection" aria-labelledby="roster-title">
      <h2 id="roster-title">{t(locale, "Elenco")}</h2>
      <p>{roster.total} {t(locale, "jogadores cadastrados")}</p>
      <SquadSort locale={locale} tab="squad" {...filters} query={context ? new URLSearchParams(playerCatalogQuery({ membershipContext: context, economicContext: context })) : undefined} />
      <SquadList locale={locale} players={roster.players} catalog={playerCatalogQuery({ ...filters, currentClub: club.id })} />
      <DirectoryPagination locale={locale} {...roster} label={t(locale, "Paginação do elenco")} href={(page) => `${path}?tab=squad&${playerCatalogQuery({ ...filters, page })}`} />
    </section>}
    {tab === "standings" && <section className="directorySection"><h2>{clubText(locale, tab)}</h2><ClubCompetitionSelector locale={locale} competitions={real.competitions} path={path} selected={rawCompetition} context={context}/>{real.competitions.length ? <ClubSelectedCompetition locale={locale} competition={selected} teamId={real.primary?.providerTeamId??club.apiFootballId??0}/> : <p className="playersEmpty">{clubRealUnavailableText(club.id,locale,club)}</p>}</section>}
    {tab === "fixtures" && <section className="directorySection"><h2>{clubText(locale, tab)}</h2>{real.competitions.length ? <ClubAggregateCalendar locale={locale} competitions={real.competitions} teamId={real.primary?.providerTeamId??club.apiFootballId??0}/> : <p className="playersEmpty">{clubRealUnavailableText(club.id,locale,club)}</p>}</section>}
    {trophies&&<ClubTrophies locale={locale} records={trophies.records}/>}
    {!overview && !roster && tab !== "standings" && tab !== "fixtures" && tab !== 'trophies' && <section className="directorySection"><h2>{clubText(locale, tab)}</h2><p className="playersEmpty">{clubText(locale, "soon")}</p></section>}
  </main>
}
