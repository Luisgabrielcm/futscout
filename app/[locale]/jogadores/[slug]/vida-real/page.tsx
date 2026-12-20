import Link from "next/link"
import { notFound } from "next/navigation"
import { t } from "../../../../../lib/i18n"
import { playerCatalogContext, playerCatalogReturnHref, playerProfileHref } from "../../../../../lib/connectedNavigation"
import type { CatalogSearchParams } from "../../../../../lib/playerCatalogParams"
import { localizedMetadata } from "../../../../../lib/i18n/metadata"
import { playerExperienceText } from "../../../../../lib/i18n/playerExperience"
import { requireLocale } from "../../../../../lib/i18n/server"
import { getPlayerRealLifeBySlug } from "../../../../../services/playerRealLifeService"
import PlayerRealTeams from "../../../../components/PlayerRealTeams"
import PlayerRealHistory from "../../../../components/PlayerRealHistory"
import PlayerSeasonStatistics from "../../../../components/PlayerSeasonStatistics"
import PlayerExperienceNav from "../../../../components/PlayerExperienceNav"
import PlayerRealLifeHeader from "../../../../components/PlayerRealLifeHeader"
import { confirmedEconomicFreeAgent } from "../../../../../lib/publicEconomicOverlay"
import PlayerPublishedEconomics from "../../../../components/PlayerPublishedEconomics"
import { recoveredRealPortrait } from '../../../../../lib/gamePortraitRecovery'
import PlayerEconomicSources, { economicSourcesRequested, PlayerSourcesFooter } from "../../../../components/PlayerEconomicSources"

type RealLifePageProps = { params: Promise<{ slug: string; locale?: string }>; searchParams?: Promise<CatalogSearchParams> }

export default async function PlayerRealLifePage({ params, searchParams }: RealLifePageProps) {
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const originalPlayer = await getPlayerRealLifeBySlug(slug)
  if (!originalPlayer) notFound()
  const portrait = recoveredRealPortrait(originalPlayer)
  const player = portrait ? {...originalPlayer,imageUrl:portrait.src} : originalPlayer
  const query = await searchParams
  const catalogContext = playerCatalogContext(query?.catalog)
  const sources = economicSourcesRequested(query?.economy)
  const confirmedRealClub = player.transferContexts?.real?.playingClub?.name ?? player.clubContexts?.real?.club?.name ?? player.approvedCurrentClub?.name
  const publishedEconomics = await PlayerPublishedEconomics({ playerId: player.id, eaId: player.eaId, dateOfBirth: player.dateOfBirth, locale, presentation: "header", freeAgentConfirmed: confirmedEconomicFreeAgent(player, "REAL"), realMarketValue: player.realMarketValue, confirmedRealClub, retiredConfirmed: player.transferContexts?.real?.clubState === "RETIRED" || player.clubContexts?.real?.status === "RETIRED",
    renderHeader: (economics, details) => sources
      ? <PlayerEconomicSources locale={locale} slug={slug} name={player.name} catalogContext={catalogContext} real>{details}</PlayerEconomicSources>
      : <PlayerRealLifeHeader locale={locale} player={player} economics={economics} />,
  })
  if (sources) return publishedEconomics

  return <><main className="playerPage playerRealLifePage">
    <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}>
      <Link href={playerCatalogReturnHref(locale, catalogContext)}>{t(locale, catalogContext ? "Voltar aos resultados" : "Jogadores")}</Link><span aria-hidden="true">›</span>
      <Link href={playerProfileHref(locale, slug, catalogContext)}>{player.name}</Link><span aria-hidden="true">›</span>
      <span aria-current="page">{playerExperienceText(locale, "realLife")}</span>
    </nav>
    {publishedEconomics ?? <PlayerRealLifeHeader locale={locale} player={player} />}
    {portrait && <small className="nativePhotoCredit">{locale === 'pt' ? 'Foto' : 'Photo'}: {portrait.author} · <a href={portrait.sourceUrl}>{locale === 'pt' ? 'Fonte' : 'Source'}</a> · <a href={portrait.licenseUrl}>{portrait.license}</a></small>}
    <PlayerExperienceNav locale={locale} slug={slug} active="real" catalogContext={catalogContext} />
    <PlayerRealTeams locale={locale} player={player} />
    <PlayerRealHistory locale={locale} section="summary" />
    <PlayerSeasonStatistics locale={locale} rows={player.statistics ?? []} />
    <PlayerRealHistory locale={locale} section="trophies" />
    <PlayerRealHistory locale={locale} section="transfers" />
  </main><PlayerSourcesFooter locale={locale} slug={slug} catalogContext={catalogContext} real /></>
}

export async function generateMetadata({ params }: RealLifePageProps) {
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const player = await getPlayerRealLifeBySlug(slug)
  const path = `/jogadores/${encodeURIComponent(slug)}/vida-real`
  if (!player) return localizedMetadata(locale, path, t(locale, "Jogador não encontrado"), true)
  return localizedMetadata(locale, path, `${player.name} · ${playerExperienceText(locale, "realLife")}`)
}
