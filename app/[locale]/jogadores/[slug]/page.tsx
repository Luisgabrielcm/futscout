import { formatCompactCurrency } from "../../../../utils/formatCurrency"
import { readFC27Economics } from "../../../../services/fc27EconomicRead.server"
import { FC27_POLICY, fc27PublicationReady } from "../../../../lib/fc27Economics"
import Link from "next/link"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { t } from "../../../../lib/i18n"
import { playerCatalogContext, playerCatalogReturnHref } from "../../../../lib/connectedNavigation"
import type { CatalogSearchParams } from "../../../../lib/playerCatalogParams"
import { localizedMetadata } from "../../../../lib/i18n/metadata"
import { requireLocale } from "../../../../lib/i18n/server"
import { visualText } from "../../../../lib/i18n/visualRevision"
import { getPlayerBySlug } from "../../../../services/playerService"
import { manualWage, readManualEconomics } from "../../../../services/adminEconomic.server"
import { readResearchEconomics } from "../../../../services/researchEconomicRead.server"
import { researchFixedSalary, researchWage } from "../../../../lib/researchEconomic"
import { publicClause, publicContractUntil, publicEconomicOverlay } from "../../../../lib/publicEconomicOverlay"
import { withoutWeeklyUnit } from "../../../../lib/playerCareerPresentation"
import { wagePresentation } from "../../../../lib/wagePublication"
import PlayerActions from "../../../components/PlayerActions"
import PlayerDiscovery from "../../../components/PlayerDiscovery"
import RecentPlayers from "../../../components/RecentPlayers"
import PlayerAttributes from "../../../components/PlayerAttributes"
import PlayerGoalkeeperAttributes from "../../../components/PlayerGoalkeeperAttributes"
import { nativeGoalkeeperGroups } from '../../../../lib/nativeFc27Profile'
import PlayerExperienceNav from "../../../components/PlayerExperienceNav"
import PlayerHeader from "../../../components/PlayerHeader"
import PlayerPlayStyles from "../../../components/PlayerPlayStyles"
import SimilarGamePlayers from "../../../components/SimilarGamePlayers"
import PlayerPositions from "../../../components/PlayerPositions"
import PlayerFcIq from '../../../components/PlayerFcIq'
import ProfileAdSlot from "../../../components/ProfileAdSlot"
import ProfileRatingScale from "../../../components/ProfileRatingScale"
import PlayerGameTeams from "../../../components/PlayerGameTeams"
import PlayerQuickProfile from "../../../components/PlayerQuickProfile"
import { recoveredGamePortrait } from '../../../../lib/gamePortraitRecovery'
import ScoutAnalysis from "../../../components/ScoutAnalysis"
import EaAvailability from '../../../components/EaAvailability'
import EconomicSummary from "../../../components/EconomicSummary"
import PlayerEconomicSources, { economicSourcesRequested, PlayerSourcesFooter } from "../../../components/PlayerEconomicSources"

type PlayerPageProps = { params: Promise<{ slug: string; locale?: string }>; searchParams?: Promise<CatalogSearchParams> }

export default async function PlayerPage({ params, searchParams }: PlayerPageProps) {
  await connection()
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const profile = await getPlayerBySlug(slug)
  if (!profile) notFound()
  const query = await searchParams
  const catalogContext = playerCatalogContext(query?.catalog)
  const sources = economicSourcesRequested(query?.economy)
  const returnHref = playerCatalogReturnHref(locale, catalogContext)
  const returnLabel = t(locale, catalogContext ? "Voltar aos resultados" : "Jogadores")
  const GenericEconomicSection = globalThis.process?.env.GENERIC_ECONOMICS_READ_ENABLED === "1"
    ? (await import("../../../components/GenericEconomicSection")).default : undefined

  if (profile.status === "incomplete") {
    const manual = (await readManualEconomics([profile.id])).get(profile.id)
    const research = (await readResearchEconomics([profile.id])).get(profile.id)
    const economic = publicEconomicOverlay(manual, research)
    const wage = wagePresentation(manualWage(profile.id, manual) ?? researchWage(profile.id, research), profile.id, locale)
    const fixedSalary = !manual?.salary && !researchWage(profile.id, research) ? researchFixedSalary(research, locale) : undefined
    if (sources) return <PlayerEconomicSources locale={locale} slug={slug} name={profile.name} catalogContext={catalogContext}>
      {wage && <p>{wage.label} · {wage.detail}</p>}
      {fixedSalary && <p>{fixedSalary.title} · {fixedSalary.detail}</p>}
    </PlayerEconomicSources>
    return <><main className="playerPage">
      <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}>
        <Link href={returnHref} className="backButton">{returnLabel}</Link>
        <span aria-hidden="true">›</span><span aria-current="page">{profile.name}</span>
      </nav>
      <div className="playersEmpty">
        <h1>{profile.name}</h1>
        <EaAvailability availability={profile.eaAvailability} locale={locale} />
        <PlayerActions locale={locale} slug={slug} name={profile.name} />
        <PlayerExperienceNav locale={locale} slug={slug} active="ea" catalogContext={catalogContext} />
        <p>{t(locale, "Perfil incompleto: os atributos deste jogador ainda não estão disponíveis. Nenhuma estatística foi estimada para preencher esses dados.")}</p>
        <EconomicSummary locale={locale} context="GAME" fields={{
          marketValue: "—", weeklySalary: formatCompactCurrency(withoutWeeklyUnit(wage?.value ?? fixedSalary?.value) ?? "—", locale),
          contractUntil: publicContractUntil(economic, locale), releaseClause: formatCompactCurrency(publicClause(economic, locale), locale),
        }} />
        {GenericEconomicSection && <GenericEconomicSection playerId={profile.id} locale={locale} />}
      </div>
      <RecentPlayers locale={locale} current={{ slug, name: profile.name }} />
    </main><PlayerSourcesFooter locale={locale} slug={slug} catalogContext={catalogContext} /></>
  }

  const portrait = recoveredGamePortrait(profile.player)
  const player = portrait ? { ...profile.player, image: portrait.src } : profile.player
  const isGoalkeeper = player.position === "GOL"
  const manual = (await readManualEconomics([player.id])).get(player.id)
  const research = (await readResearchEconomics([player.id])).get(player.id)
  const wage = manualWage(player.id, manual) ?? researchWage(player.id, research) ?? player.wage
  const economic = publicEconomicOverlay(manual, research)
  const header = <PlayerHeader locale={locale} player={player} careerEconomics={{ active: fc27PublicationReady(FC27_POLICY), view: await readFC27Economics(player.id, "GAME") }} valueContext="career-mode" wage={wage}
    presentation={sources ? "sources" : "header"} fixedSalary={!manual?.salary && !researchWage(player.id, research) ? researchFixedSalary(research, locale) : undefined} economicOverlay={economic} />
  if (sources) return <PlayerEconomicSources locale={locale} slug={slug} name={player.name} catalogContext={catalogContext}>{header}</PlayerEconomicSources>
  return <><main className="playerPage gameProfile">
    <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}>
      <Link href={returnHref} className="backButton">{returnLabel}</Link>
      <span aria-hidden="true">›</span><span aria-current="page">{player.name}</span>
    </nav>
    {header}
    <EaAvailability availability={player.eaAvailability} locale={locale} />
    <PlayerQuickProfile locale={locale} player={player} />
    {portrait && <small className="nativePhotoCredit">{locale === 'pt' ? 'Foto' : 'Photo'}: {portrait.author} · <a href={portrait.sourceUrl}>{locale === 'pt' ? 'Fonte' : 'Source'}</a> · <a href={portrait.licenseUrl}>{portrait.license}</a></small>}
    <PlayerActions locale={locale} slug={player.slug} name={player.name} showDislike />
    <PlayerExperienceNav locale={locale} slug={slug} active="ea" catalogContext={catalogContext} />
    {GenericEconomicSection && <GenericEconomicSection playerId={player.id} locale={locale} />}

    <PlayerGameTeams locale={locale} player={player} />
    <section id="ea-sports-fc" className="profileSection" data-domain="ea" aria-label="EA SPORTS FC">
      <div className={isGoalkeeper ? undefined : "gameProfileColumns"}>
        {!isGoalkeeper && <PlayerPositions locale={locale} player={player} />}
        <div className="gameProfileRoles">
          <PlayerFcIq locale={locale} view={player.fcIq} />
          <ProfileAdSlot locale={locale} slot="roles" />
        </div>
      </div>
      {!isGoalkeeper && <>
        <ProfileRatingScale locale={locale} />
        <p className="gamePositionKey">{locale === "pt" ? "P: posição principal EA · S: posição secundária EA" : "P: EA primary position · S: EA secondary position"}</p>
      </>}
    </section>

    <section id="attributes" className="profileSection" data-domain="ea" aria-label={visualText(locale, "attributes")}>
      <span className="sectionEyebrow">EA SPORTS FC</span>
      {isGoalkeeper
        ? <><PlayerGoalkeeperAttributes locale={locale} attributes={player.goalkeeperAttributes ?? null} />
          {player.nativeGameProfile?.goalkeeperGeneralAttributes && <div className="nativeKeeperGeneral">
            <small className="nativeProfileSource">FC27 · {locale === 'pt' ? 'atributos individuais do elenco' : 'individual attributes from roster'} {player.nativeGameProfile.rosterVersion ?? '1199'}</small>
            <PlayerAttributes locale={locale} title={locale === 'pt' ? 'Atributos gerais do goleiro' : 'Goalkeeper general attributes'} attributes={nativeGoalkeeperGroups(player.nativeGameProfile.goalkeeperGeneralAttributes)} /></div>}</>
        : <PlayerAttributes locale={locale} attributes={player.attributes} />}
    </section>
    <div id="playstyles" className="profileSection gameProfileColumns" data-domain="ea">
      <PlayerPlayStyles locale={locale} player={player} />
      {!isGoalkeeper && <ScoutAnalysis locale={locale} player={player} />}
    </div>
    <ProfileAdSlot locale={locale} slot="analysis" />
    <SimilarGamePlayers locale={locale} player={player} catalogContext={catalogContext} />
    <PlayerDiscovery locale={locale} position={player.position} leagueSlug={player.leagueSlug} />
    <RecentPlayers locale={locale} current={{ slug: player.slug, name: player.name }} />
  </main><PlayerSourcesFooter locale={locale} slug={slug} catalogContext={catalogContext} /></>
}

export async function generateMetadata({ params }: PlayerPageProps) {
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const profile = await getPlayerBySlug(slug)
  if (!profile) return localizedMetadata(locale, `/jogadores/${encodeURIComponent(slug)}`, t(locale, "Jogador não encontrado"), true)
  const name = profile.status === "incomplete" ? profile.name : profile.player.name
  return {
    ...localizedMetadata(locale, `/jogadores/${encodeURIComponent(slug)}`, t(locale, "playerDetailTitle", { name })),
    description: locale === "pt"
      ? `Explore o perfil de ${name} no FutScout. Consulte os dados disponíveis e compare opções para seu elenco no Modo Carreira.`
      : `Explore ${name}'s profile on FutScout. Browse available data and compare options for your Career Mode squad.`,
  }
}
