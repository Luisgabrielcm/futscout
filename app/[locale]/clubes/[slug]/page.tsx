import {clubRealUnavailableText,clubRealApplicability} from '../../../../lib/clubRealAvailability'
import { t, localizedHref } from "../../../../lib/i18n"
import { requireLocale } from "../../../../lib/i18n/server"
import { localizedMetadata } from "../../../../lib/i18n/metadata"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getClubBySlug, getClubPlayers, getClubRoster, getClubOverviewRoster } from "../../../../services/clubService"
import { getLatestOfficialClubLineup } from "../../../../services/officialLineupService"
import { parsePlayerCatalogParams, playerCatalogQuery } from "../../../../lib/playerCatalogParams"
import { clubText, CLUB_TABS, resolveClubTab } from "../../../../lib/i18n/clubExperience"
import { directoryHref } from "../../../../lib/directoryCatalogParams"
import { ClubRatingPanel, ClubPitch, SquadSort } from "../../../components/ClubExperience"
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
import {selectedEaCatalog} from '../../../../lib/selectedEaCatalog.server'
import {nativeClubRosterRoles} from '../../../../lib/squadNativeLineup'
import ClubSquad from '../../../components/ClubSquad'
import styles from '../../../components/ClubDirectory.module.css'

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
  const filters = { membershipContext: context, economicContext: context, search: parsed.search, page: parsed.page, sort: parsed.sort ?? "overall-desc" as const }
  const roster = tab === "squad" ? await getClubPlayers(club.id, filters, locale) : null
  const [overview,country,nativeRoster] = await Promise.all([
    tab === 'overview' ? getClubOverviewRoster(club.id,locale,context) : null,
    getClubCountry(club),
    (tab === 'overview' || tab === 'squad') && context !== 'REAL' ? getClubRoster(club.id,locale,context) : [],
  ])
  const path = localizedHref(locale, `/clubes/${encodeURIComponent(club.slug)}`)
  const contextSuffix = context ? `&membershipContext=${context}` : ""
  const officialLineup = (overview || roster) && context === 'REAL' ? await getLatestOfficialClubLineup(club.id) : null
  const native = nativeClubRosterRoles(nativeRoster,context !== 'REAL' ? selectedEaCatalog() : null)
  const roles = context === 'REAL' ? {starters:officialLineup?.startXI.flatMap(row=>row.catalog?[row.catalog.id]:[])??[],substitutes:officialLineup?.substitutes?.flatMap(row=>row.catalog?[row.catalog.id]:[])??[]} : native
  const real = tab === "standings" || tab === "fixtures" ? await getClubRealCompetitions(club.league.id, club.id, club.apiFootballId, context) : {primary:null,competitions:[]}
  const trophies=tab==='trophies'?await getClubTrophies(club.id):null
  const noRealCompetition=clubRealApplicability(club)==='GAME_ONLY_NO_REAL_COMPETITION'
  const competition=real.primary
  const rawCompetition=Array.isArray(query.competition)?query.competition[0]:query.competition
  const selected=rawCompetition===undefined?real.competitions[0]:real.competitions.find(c=>String(c.providerLeagueId)===rawCompetition)
  const displayedLeague = competition?.league ?? club.league
  return <main className={`playersPage directoryPage clubProfilePage ${styles.profile}`}>
    <DirectoryNav locale={locale} />
    <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}><Link href={directoryHref(localizedHref(locale, "/clubes"), { membershipContext: context })} className="backButton">{t(locale, "← Todos os clubes")}</Link><span aria-hidden="true">›</span><span aria-current="page">{club.name}</span></nav>
    <header className="playersPageHeader directoryHeader clubProfileHero">
      <DirectoryBadge locale={locale} name={club.name} asset={club.asset} />
      <div><span className="sectionEyebrow">FUTSCOUT · {clubText(locale, "squad")}</span><h1>{club.name}</h1>
        <p>{(tab === "standings" || tab === "fixtures") && !competition ? (noRealCompetition ? (locale === "pt" ? "Sem competição Real aplicável" : "No applicable real-world competition") : (locale === "pt" ? "Liga Real ainda não disponível" : "Real league not yet available")) : <ClubLeagueLabel href={competition?.hasCatalogLeague === false ? null : localizedHref(locale, `/ligas/${encodeURIComponent(displayedLeague.slug)}${context ? "?membershipContext=" + context : ""}`)}><LeagueLogo locale={locale} name={displayedLeague.name} asset={displayedLeague.asset} size="small" /><span>{displayedLeague.name}</span></ClubLeagueLabel>}</p>
        <p>{club._count.players} {t(locale, "jogadores cadastrados")}</p>
        <p>{country.country ? <CountryFlag locale={locale} country={country.country}/> : <span>{locale==='pt'?'País não informado':'Country not informed'}</span>}</p>
      </div>
    </header>
    <ClubRatingPanel locale={locale} eaTeamId={club.externalId} />
    <nav className="clubTabs" aria-label={t(locale, "Clubes")}>{CLUB_TABS.filter(value=>value!=='transfers'&&value!=='history').map(value => <Link key={value}
      prefetch={false} aria-current={tab === value ? "page" : undefined} href={`${path}?tab=${value}${contextSuffix}`}>{clubText(locale, value)}{value !== "overview" && value !== "squad" && value !== "standings" && value !== "fixtures" && value !== 'trophies' && <span className="tabUpcoming" aria-hidden="true">·</span>}</Link>)}</nav>
    {overview && <ClubPitch locale={locale} players={overview} nativeSetup={native.setup} showRoster={false} catalog={playerCatalogQuery({ membershipContext: context, economicContext: context, currentClub: club.id })} officialLineup={officialLineup} squadHref={`${path}?tab=squad${contextSuffix}`} />}
    {roster && <section className="directorySection" aria-labelledby="roster-title">
      <h2 id="roster-title">{t(locale, "Elenco")}</h2>
      <p>{roster.total} {t(locale, "jogadores cadastrados")}</p>
      <SquadSort locale={locale} tab="squad" {...filters} query={context ? new URLSearchParams(playerCatalogQuery({ membershipContext: context, economicContext: context })) : undefined} />
      <p>{context==='REAL' ? (locale==='pt'?'Grupos da última escalação oficial disponível. Demais jogadores não são presumidos reservas.':'Groups from the latest available official lineup. Other players are not assumed to be substitutes.') : (locale==='pt'?'Grupos conforme os vínculos confirmados do jogo. Demais jogadores permanecem separados.':'Groups follow confirmed game lineup links. Remaining players stay separate.')}</p>
      <ClubSquad locale={locale} players={roster.players} roles={roles} applied={filters} path={path} catalog={playerCatalogQuery({ ...filters, currentClub: club.id })} />
      <DirectoryPagination locale={locale} {...roster} label={t(locale, "Paginação do elenco")} href={(page) => `${path}?tab=squad&${playerCatalogQuery({ ...filters, page })}`} />
    </section>}
    {tab === "standings" && <section className="directorySection"><h2>{clubText(locale, tab)}</h2><ClubCompetitionSelector locale={locale} competitions={real.competitions} path={path} selected={rawCompetition} context={context}/>{real.competitions.length ? <ClubSelectedCompetition locale={locale} competition={selected} teamId={real.primary?.providerTeamId??club.apiFootballId??0}/> : <p className="playersEmpty">{clubRealUnavailableText(club.id,locale,club)}</p>}</section>}
    {tab === "fixtures" && <section className="directorySection"><h2>{clubText(locale, tab)}</h2>{real.competitions.length ? <ClubAggregateCalendar locale={locale} competitions={real.competitions} teamId={real.primary?.providerTeamId??club.apiFootballId??0}/> : <p className="playersEmpty">{clubRealUnavailableText(club.id,locale,club)}</p>}</section>}
    {trophies&&<ClubTrophies locale={locale} records={trophies.records}/>}
    <details className="clubSecondaryTabs"><summary>{locale==='pt'?'Mais sobre o clube':'More about the club'}</summary><nav>{(['transfers','history'] as const).map(value=><Link key={value} href={`${path}?tab=${value}${contextSuffix}`}>{clubText(locale,value)}</Link>)}</nav></details>
    {!overview && !roster && tab !== "standings" && tab !== "fixtures" && tab !== 'trophies' && <section className="directorySection"><h2>{clubText(locale, tab)}</h2><p className="playersEmpty">{clubText(locale, "soon")}</p></section>}
  </main>
}
