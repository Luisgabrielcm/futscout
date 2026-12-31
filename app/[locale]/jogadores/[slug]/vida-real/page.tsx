import Link from "next/link"
import PlayerActions from "../../../../components/PlayerActions"
import ProfileAdSlot from "../../../../components/ProfileAdSlot"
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
import { publicSeasonStatistics } from "../../../../../lib/publicSeasonStatistics"
import ProfileSectionLinks from "../../../../components/ProfileSectionLinks"
import PlayerExperienceNav from "../../../../components/PlayerExperienceNav"
import PlayerRealLifeHeader from "../../../../components/PlayerRealLifeHeader"
import { profileNationalityCodes } from '../../../../../services/nationalityEvidence.server'
import { confirmedEconomicFreeAgent } from "../../../../../lib/publicEconomicOverlay"
import PlayerPublishedEconomics from "../../../../components/PlayerPublishedEconomics"
import { recoveredRealPortrait } from '../../../../../lib/gamePortraitRecovery'
import FavoriteListDestination from "../../../../components/FavoriteListDestination"
import { favoriteListIntent, withFavoriteList } from "../../../../../lib/favoriteListNavigation"

type RealLifePageProps = { params: Promise<{ slug: string; locale?: string }>; searchParams?: Promise<CatalogSearchParams> }

export default async function PlayerRealLifePage({ params, searchParams }: RealLifePageProps) {
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const originalPlayer = await getPlayerRealLifeBySlug(slug)
  if (!originalPlayer) notFound()
  const portrait = recoveredRealPortrait(originalPlayer)
  const player = portrait ? {...originalPlayer,imageUrl:portrait.src} : originalPlayer
  const nationalities = profileNationalityCodes(player, 'REAL')
  const query = await searchParams
  const listId = favoriteListIntent(query?.list)
  const catalogContext = withFavoriteList(playerCatalogContext(query?.catalog), listId)
  const confirmedRealClub = player.transferContexts?.real?.playingClub?.name ?? player.clubContexts?.real?.club?.name ?? player.approvedCurrentClub?.name
  const publishedEconomics = await PlayerPublishedEconomics({ playerId: player.id, eaId: player.eaId, dateOfBirth: player.dateOfBirth, locale, presentation: "header", freeAgentConfirmed: confirmedEconomicFreeAgent(player, "REAL"), realMarketValue: player.realMarketValue, confirmedRealClub, retiredConfirmed: player.transferContexts?.real?.clubState === "RETIRED" || player.clubContexts?.real?.status === "RETIRED",
    renderHeader: (economics) => <PlayerRealLifeHeader locale={locale} player={player} economics={economics} confirmedAdditionalNationalities={nationalities} />,
  })
  return <main className="playerPage playerRealLifePage">
    <FavoriteListDestination locale={locale} listId={listId} catalog={catalogContext} context="REAL" />
    <nav className="entityBreadcrumb" aria-label={t(locale, "Catálogo FutScout")}>
      <Link href={playerCatalogReturnHref(locale, catalogContext)}>{t(locale, catalogContext ? "Voltar aos resultados" : "Jogadores")}</Link><span aria-hidden="true">›</span>
      <Link href={playerProfileHref(locale, slug, catalogContext)}>{player.name}</Link><span aria-hidden="true">›</span>
      <span aria-current="page">{playerExperienceText(locale, "realLife")}</span>
    </nav>
    <PlayerExperienceNav locale={locale} slug={slug} active="real" catalogContext={catalogContext} />
    <div id="profile-summary">{publishedEconomics ?? <PlayerRealLifeHeader locale={locale} player={player} confirmedAdditionalNationalities={nationalities} />}</div>
    <ProfileSectionLinks locale={locale} sections={[
      { id: "profile-summary", pt: "Resumo", en: "Summary" },
      ...(player.statistics?.length ? [{ id: "statistics", pt: "Estatísticas", en: "Statistics" }] : []),
      { id: "real-summary-title", pt: "Carreira", en: "Career" },
      { id: "real-transfers-title", pt: "Transferências", en: "Transfers" },
    ]} />
    <PlayerActions locale={locale} slug={slug} name={player.name} favoriteListId={listId === undefined ? undefined : null} />
    <PlayerRealTeams locale={locale} player={player} />
    <PlayerSeasonStatistics locale={locale} rows={publicSeasonStatistics(player.statistics ?? [])} />
    <PlayerRealHistory locale={locale} section="summary" collapseEmpty />
    <PlayerRealHistory locale={locale} section="trophies" collapseEmpty />
    <PlayerRealHistory locale={locale} section="transfers" collapseEmpty />
    <ProfileAdSlot locale={locale} slot="analysis" layout="horizontal" />
  </main>
}

export async function generateMetadata({ params }: RealLifePageProps) {
  const { slug, locale: routeLocale } = await params
  const locale = requireLocale(routeLocale ?? "pt")
  const player = await getPlayerRealLifeBySlug(slug)
  const path = `/jogadores/${encodeURIComponent(slug)}/vida-real`
  if (!player) return localizedMetadata(locale, path, t(locale, "Jogador não encontrado"), true)
  return localizedMetadata(locale, path, `${player.name} · ${playerExperienceText(locale, "realLife")}`)
}
