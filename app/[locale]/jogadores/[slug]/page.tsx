import Link from "next/link"
import { notFound } from "next/navigation"
import { connection } from "next/server"
import { t } from "../../../../lib/i18n"
import { playerCatalogContext, playerCatalogReturnHref } from "../../../../lib/connectedNavigation"
import type { CatalogSearchParams } from "../../../../lib/playerCatalogParams"
import { localizedMetadata } from "../../../../lib/i18n/metadata"
import { playerExperienceText } from "../../../../lib/i18n/playerExperience"
import { requireLocale } from "../../../../lib/i18n/server"
import { visualText } from "../../../../lib/i18n/visualRevision"
import { getPlayerBySlug } from "../../../../services/playerService"
import { manualWage, readManualEconomics } from "../../../../services/adminEconomic.server"
import { readResearchEconomics } from "../../../../services/researchEconomicRead.server"
import { researchFixedSalary, researchWage } from "../../../../lib/researchEconomic"
import { publicClause, publicContractUntil, publicEconomicOverlay } from "../../../../lib/publicEconomicOverlay"
import { wagePresentation } from "../../../../lib/wagePublication"
import PlayerActions from "../../../components/PlayerActions"
import PlayerDiscovery from "../../../components/PlayerDiscovery"
import RecentPlayers from "../../../components/RecentPlayers"
import PlayerAttributes from "../../../components/PlayerAttributes"
import PlayerGoalkeeperAttributes from "../../../components/PlayerGoalkeeperAttributes"
import PlayerExperienceNav from "../../../components/PlayerExperienceNav"
import PlayerHeader from "../../../components/PlayerHeader"
import PlayerPlayStyles from "../../../components/PlayerPlayStyles"
import PlayerPositions from "../../../components/PlayerPositions"
import PlayerQuickProfile from "../../../components/PlayerQuickProfile"
import ScoutAnalysis from "../../../components/ScoutAnalysis"
import GoalkeeperScoutAnalysis from "../../../components/GoalkeeperScoutAnalysis"

type PlayerPageProps = { params: Promise<{ slug: string; locale?: string }>; searchParams?: Promise<CatalogSearchParams> }

export default async function PlayerPage({ params, searchParams }: PlayerPageProps) {
  await connection()
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const profile = await getPlayerBySlug(slug)
  if (!profile) notFound()
  const catalogContext = playerCatalogContext((await searchParams)?.catalog)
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
    return <main className="playerPage">
      <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}>
        <Link href={returnHref} className="backButton">{returnLabel}</Link>
        <span aria-hidden="true">›</span><span aria-current="page">{profile.name}</span>
      </nav>
      <div className="playersEmpty">
        <h1>{profile.name}</h1>
        <PlayerActions locale={locale} slug={slug} name={profile.name} />
        <PlayerExperienceNav locale={locale} slug={slug} active="ea" catalogContext={catalogContext} />
        <p>{t(locale, "Perfil incompleto: os atributos deste jogador ainda não estão disponíveis. Nenhuma estatística foi estimada para preencher esses dados.")}</p>
        <dl className="careerFields" aria-label={visualText(locale, "economicData")}>
          <div><dt>{visualText(locale, "weeklySalary")}</dt><dd>{wage?.value ?? "—"}</dd></div>
          {fixedSalary && <div><dt>{fixedSalary.title}</dt><dd>{fixedSalary.value}
            <small className="mutedText" style={{ display: "block" }}>{fixedSalary.detail}</small>
            <a href={fixedSalary.sourceUrl} target="_blank" rel="noopener noreferrer">{locale === "pt" ? "Fonte" : "Source"}</a>
          </dd></div>}
          <div><dt>{visualText(locale, "contractUntil")}</dt><dd>{publicContractUntil(economic, locale)}</dd></div>
          <div><dt>{visualText(locale, "releaseClause")}</dt><dd>{publicClause(economic, locale)}</dd></div>
        </dl>
        {GenericEconomicSection && <GenericEconomicSection playerId={profile.id} locale={locale} />}
      </div>
      <RecentPlayers locale={locale} current={{ slug, name: profile.name }} />
    </main>
  }

  const player = profile.player
  const isGoalkeeper = player.position === "GOL"
  const manual = (await readManualEconomics([player.id])).get(player.id)
  const research = (await readResearchEconomics([player.id])).get(player.id)
  const wage = manualWage(player.id, manual) ?? researchWage(player.id, research) ?? player.wage
  const economic = publicEconomicOverlay(manual, research)
  return <main className="playerPage">
    <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}>
      <Link href={returnHref} className="backButton">{returnLabel}</Link>
      <span aria-hidden="true">›</span><span aria-current="page">{player.name}</span>
    </nav>
    <PlayerHeader locale={locale} player={player} valueContext="career-mode" wage={wage}
      fixedSalary={!manual?.salary && !researchWage(player.id, research) ? researchFixedSalary(research, locale) : undefined} economicOverlay={economic} />
    <PlayerActions locale={locale} slug={player.slug} name={player.name} />
    <PlayerExperienceNav locale={locale} slug={slug} active="ea" catalogContext={catalogContext} />
    {GenericEconomicSection && <GenericEconomicSection playerId={player.id} locale={locale} />}

    <section id="ea-sports-fc" className="profileSection" data-domain="ea" aria-labelledby="ea-title">
      <span className="sectionEyebrow">{playerExperienceText(locale, "eaContext")}</span>
      <h2 id="ea-title">EA SPORTS FC</h2>
      <PlayerQuickProfile locale={locale} player={player} />
      <dl className="careerFields eaCatalogContext">
        <div><dt>{visualText(locale, "catalogClub")}</dt><dd>{player.transferContexts?.game ? player.transferContexts.game.clubLabel : player.clubContexts ?
          player.clubContexts.game.status === "CLUB" ? player.clubContexts.game.club!.name :
          player.clubContexts.game.status === "NG_FA" ? "NG - FA" : "—" : player.club?.name ?? "—"}</dd></div>
        <div><dt>{visualText(locale, "catalogLeague")}</dt><dd>{player.league ?? "—"}</dd></div>
      </dl>
      {isGoalkeeper
        ? <GoalkeeperScoutAnalysis locale={locale} attributes={player.goalkeeperAttributes ?? null} />
        : <PlayerPositions locale={locale} player={player} />}
    </section>

    <section id="attributes" className="profileSection" data-domain="ea" aria-label={visualText(locale, "attributes")}>
      <span className="sectionEyebrow">EA SPORTS FC</span>
      {isGoalkeeper
        ? <PlayerGoalkeeperAttributes locale={locale} attributes={player.goalkeeperAttributes ?? null} />
        : <PlayerAttributes locale={locale} attributes={player.attributes} />}
    </section>
    <div id="playstyles" className="profileSection" data-domain="ea">
      <PlayerPlayStyles locale={locale} player={player} />
    </div>
    {!isGoalkeeper && <section className="profileSection" data-domain="ea">
      <ScoutAnalysis locale={locale} player={player} />
    </section>}
    <PlayerDiscovery locale={locale} position={player.position} leagueSlug={player.leagueSlug} />
    <RecentPlayers locale={locale} current={{ slug: player.slug, name: player.name }} />
  </main>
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
