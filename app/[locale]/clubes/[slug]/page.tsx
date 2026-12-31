import CompetitionIdentity from '../../../components/CompetitionIdentity'
import { PageTrail } from '../../../components/PageNavigation'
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
import CountryFlag from "../../../components/CountryFlag"
import {getClubCountry, getClubProfileFacts} from "../../../../services/clubCountryRead.server"
import { ClubLeagueLabel } from "../../../components/ClubLeagueLabel"
import { getClubRealCompetitions } from "../../../../services/clubRealSeasonRead.server"
import { ClubCompetitionSelector, ClubSelectedCompetition, ClubAggregateCalendar } from "../../../components/ClubMultiCompetition"
import {getClubTrophies} from '../../../../services/clubTrophyRead.server'
import {ClubTrophies} from '../../../components/ClubTrophies'
import {selectedEaCatalog} from '../../../../lib/selectedEaCatalog.server'
import {nativeClubRosterRoles} from '../../../../lib/squadNativeLineup'
import ClubSquad from '../../../components/ClubSquad'
import {ClubInformation, ClubOverviewSummaries, ClubHistory} from '../../../components/ClubOverviewPanels'
import {clubCampaignMilestones,hasClubCampaignHighlights} from '../../../../lib/clubCampaignMilestones'
import overviewStyles from '../../../components/ClubOverviewPage.module.css'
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
  const [overview,country,nativeRoster,publishedFacts] = await Promise.all([
    tab === 'overview' ? getClubOverviewRoster(club.id,locale,context) : null,
    getClubCountry(club),
    (tab === 'overview' || tab === 'squad') && context !== 'REAL' ? getClubRoster(club.id,locale,context) : [],
    getClubProfileFacts(club),
  ])
  const path = localizedHref(locale, `/clubes/${encodeURIComponent(club.slug)}`)
  const contextSuffix = context ? `&membershipContext=${context}` : ""
  const officialLineup = (overview || roster) && context === 'REAL' ? await getLatestOfficialClubLineup(club.id) : null
  const native = nativeClubRosterRoles(nativeRoster,context !== 'REAL' ? selectedEaCatalog() : null)
  const roles = context === 'REAL' ? {starters:officialLineup?.startXI.flatMap(row=>row.catalog?[row.catalog.id]:[])??[],substitutes:officialLineup?.substitutes?.flatMap(row=>row.catalog?[row.catalog.id]:[])??[]} : native
  const real = (tab === "overview" || tab === "standings" || tab === "fixtures" || tab === 'history') ? await getClubRealCompetitions(club.league.id, club.id, club.apiFootballId, context) : {primary:null,competitions:[]}
  const trophies=['overview','trophies','history'].includes(tab)?await getClubTrophies(club.id,{id:club.id,slug:club.slug,externalId:club.externalId,apiFootballId:club.apiFootballId,leagueId:club.league.id}):null
  const historical=trophies?.historyFacts
  const facts={...publishedFacts,founded:publishedFacts.founded??historical?.founded??null,stadium:publishedFacts.stadium??historical?.stadium??null,
    ...(historical?.name&&!publishedFacts.realName?{realName:historical.name}:{}),...(historical?.coach?{coach:historical.coach}:{}),...(historical?.diagram?{diagram:historical.diagram}:{})}
  const noRealCompetition=clubRealApplicability(club)==='GAME_ONLY_NO_REAL_COMPETITION'
  // Real competition summaries must not replace the Game league in the club identity.
  const competition=context==='REAL'||tab==='standings'||tab==='fixtures'?real.primary:null
  const rawCompetition=Array.isArray(query.competition)?query.competition[0]:query.competition
  const selected=rawCompetition===undefined?real.competitions[0]:real.competitions.find(c=>String(c.providerLeagueId)===rawCompetition)
  const displayedLeague = competition?.league ?? club.league
  const showCampaignHighlights=hasClubCampaignHighlights(String(club.externalId))
  const campaigns=showCampaignHighlights?clubCampaignMilestones(String(club.externalId)):[]
  const tabHref=(value:string)=>`${path}?tab=${value}${contextSuffix}`
  const countryNode=country.country ? <CountryFlag locale={locale} country={country.country}/> : <span>{locale==='pt'?'País não informado':'Country not informed'}</span>
  const leagueNode=<ClubLeagueLabel href={competition?.hasCatalogLeague===false?null:localizedHref(locale, `/ligas/${encodeURIComponent(displayedLeague.slug)}${context ? '?membershipContext='+context : ''}`)}><CompetitionIdentity locale={locale} name={displayedLeague.name} asset={displayedLeague.asset}/></ClubLeagueLabel>
  return <main className={`playersPage directoryPage clubProfilePage ${styles.profile} ${overviewStyles.page}`}>
    <DirectoryNav locale={locale} />
    <PageTrail items={[{label:t(locale,'Clubes'),href:directoryHref(localizedHref(locale,'/clubes'),{membershipContext:context})},
      ...((competition?.league ?? (context !== 'REAL' ? club.league : null)) ? [{label:displayedLeague.name,
        href:competition?.hasCatalogLeague===false ? undefined : localizedHref(locale,`/ligas/${encodeURIComponent(displayedLeague.slug)}${context?'?membershipContext='+context:''}`)}] : []),
      {label:club.name,...(tab !== 'overview' ? {href:tabHref('overview')} : {})},
      ...(tab !== 'overview' ? [{label:clubText(locale,tab)}] : [])]}
      fallbackHref={directoryHref(localizedHref(locale,'/clubes'),{membershipContext:context})} />
    <header className="playersPageHeader directoryHeader clubProfileHero">
      <DirectoryBadge locale={locale} name={club.name} asset={club.asset} />
      <div><span className="sectionEyebrow">FUTSCOUT · {clubText(locale, "squad")}</span><h1>{club.name}</h1>
        <p>{(tab === "standings" || tab === "fixtures") && !competition ? (noRealCompetition ? (locale === "pt" ? "Sem competição Real aplicável" : "No applicable real-world competition") : (locale === "pt" ? "Liga Real ainda não disponível" : "Real league not yet available")) : <ClubLeagueLabel href={competition?.hasCatalogLeague === false ? null : localizedHref(locale, `/ligas/${encodeURIComponent(displayedLeague.slug)}${context ? "?membershipContext=" + context : ""}`)}><CompetitionIdentity locale={locale} name={displayedLeague.name} asset={displayedLeague.asset}/></ClubLeagueLabel>}</p>
        <div className="clubIdentityMeta">{countryNode}<span>{club._count.players} {t(locale, "jogadores cadastrados")}</span></div>

      </div>
      <ClubRatingPanel locale={locale} eaTeamId={club.externalId} />
    </header>
    <nav className="clubTabs" aria-label={t(locale, "Clubes")}>{CLUB_TABS.map(value => <Link key={value}
      prefetch={false} aria-current={tab === value ? "page" : undefined} href={`${path}?tab=${value}${contextSuffix}`}>{clubText(locale, value)}</Link>)}</nav>
    {overview && <><div className="clubDashboardTop">
      <ClubPitch locale={locale} players={overview} nativeSetup={native.setup} showRoster={false} compact catalog={playerCatalogQuery({ membershipContext: context, economicContext: context, currentClub: club.id })} officialLineup={officialLineup} squadHref={tabHref('squad')} />
      <ClubInformation locale={locale} facts={facts} country={countryNode} league={leagueNode} players={overview}/>
    </div><ClubOverviewSummaries locale={locale} name={club.name} facts={facts} competitions={real.competitions} primaryLeagueId={real.primary?.providerLeagueId??null} teamId={real.primary?.providerTeamId??club.apiFootballId} records={trophies?.records??[]} campaigns={campaigns} showCampaignHighlights={showCampaignHighlights} href={tabHref} now={new Date()}/></>}
    {roster && <section className="directorySection" aria-labelledby="roster-title">
      <h2 id="roster-title">{t(locale, "Elenco")}</h2>
      <p>{roster.total} {t(locale, "jogadores cadastrados")}</p>
      <SquadSort locale={locale} tab="squad" {...filters} query={context ? new URLSearchParams(playerCatalogQuery({ membershipContext: context, economicContext: context })) : undefined} />
      <ClubSquad locale={locale} players={roster.players} roles={roles} applied={filters} path={path} catalog={playerCatalogQuery({ ...filters, currentClub: club.id })} />
      <DirectoryPagination locale={locale} {...roster} label={t(locale, "Paginação do elenco")} href={(page) => `${path}?tab=squad&${playerCatalogQuery({ ...filters, page })}`} />
    </section>}
    {tab === "standings" && <section className="directorySection"><h2>{clubText(locale, tab)}</h2><ClubCompetitionSelector locale={locale} competitions={real.competitions} path={path} selected={rawCompetition} context={context}/>{real.competitions.length ? <ClubSelectedCompetition locale={locale} competition={selected} teamId={real.primary?.providerTeamId??club.apiFootballId??0}/> : <p className="playersEmpty">{clubRealUnavailableText(club.id,locale,club)}</p>}</section>}
    {tab === "fixtures" && <section className="directorySection"><h2>{clubText(locale, tab)}</h2>{real.competitions.length ? <ClubAggregateCalendar locale={locale} competitions={real.competitions} teamId={real.primary?.providerTeamId??club.apiFootballId??0}/> : <p className="playersEmpty">{clubRealUnavailableText(club.id,locale,club)}</p>}</section>}
    {tab==='trophies'&&trophies&&<ClubTrophies locale={locale} records={trophies.records} realApplicable={!noRealCompetition}/>}
    {tab==='history' && <section className="directorySection"><h2>{clubText(locale,'history')}</h2><ClubHistory locale={locale} name={club.name} facts={facts} records={trophies?.records??[]} campaigns={campaigns} showCampaignHighlights={showCampaignHighlights} currentCompetitions={real.competitions} realApplicable={!noRealCompetition}/></section>}
  </main>
}
