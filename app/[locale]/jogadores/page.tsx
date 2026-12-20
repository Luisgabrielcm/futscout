import { FC27_POLICY, fc27PublicationReady } from "../../../lib/fc27Economics"
import { t, localizedHref, localeTags, type Locale } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import Link from "next/link"
import { Suspense } from "react"
import { getLeagues, getPlayers } from "../../../services/playerService"
import { parsePlayerCatalogParams, playerCatalogQuery } from "../../../lib/playerCatalogParams"
import { fcIqEnabled } from '../../../services/fcIqRead.server'
import FcIqFilter from '../../components/FcIqFilter'
import type { CatalogSearchParams } from "../../../lib/playerCatalogParams"
import PlayersSearch from "../../components/PlayersSearch"
import CatalogPlayerCards from "../../components/CatalogPlayerCards"
import CatalogPagination from "../../components/CatalogPagination"
import JointTransferFilters from "../../components/JointTransferFilters"
import RecentPlayers from "../../components/RecentPlayers"

type PlayersPageProps = { params?: Promise<{ locale: string }>; searchParams: Promise<CatalogSearchParams> }

// Local Suspense is intentional: a route-level loading file would also stream
// the player detail before its existence check, preventing an HTTP 404.
export default async function PlayersPage(props: PlayersPageProps) {
  const locale = requireLocale((await props.params)?.locale ?? "pt")
  return (
    <Suspense fallback={
      <main className="playersPage" aria-busy="true">
        <div className="playersEmpty" role="status">
          <h1>{t(locale, "Carregando jogadores…")}</h1>
          <p>{t(locale, "Preparando o catálogo FutScout.")}</p>
        </div>
      </main>
    }>
      <PlayersResults {...props} locale={locale} />
    </Suspense>
  )
}

async function PlayersResults({ searchParams, locale = "pt" }: PlayersPageProps & { locale?: Locale }) {
  const params = parsePlayerCatalogParams(await searchParams)
  const [result, leagues] = await Promise.all([
    getPlayers({ ...params, pageSize: 24 }, { locale }),
    getLeagues(),
  ])
  const query = playerCatalogQuery(params)
  function createPageHref(page: number) {
    return localizedHref(locale, `/jogadores?${playerCatalogQuery({ ...params, page })}`)
  }

  return (
    <main className="playersPage">
      <Link href={localizedHref(locale, "/")} className="backButton">{t(locale, "← Voltar")}</Link>
      <header className="playersPageHeader">
        <span>DATABASE</span>
        <h1>{t(locale, "Jogadores")}</h1>
        <p>{t(locale, "Explore os jogadores disponíveis no FutScout e encontre a melhor opção para seu elenco.")}</p>
      </header>
      <div className="playersResultsSummary">
        <strong>{result.total.toLocaleString(localeTags[locale])}</strong>{" "}
        {result.total === 1 ? t(locale, "jogador encontrado") : t(locale, "jogadores encontrados")}
      </div>
      {result.jointFilterClubs && <JointTransferFilters locale={locale} params={params} clubs={result.jointFilterClubs} nations={result.jointFilterNations ?? []} />}
      {fcIqEnabled() && params.membershipContext !== 'REAL' && params.economicContext !== 'REAL' && <FcIqFilter params={params} locale={locale} />}
      {params.membershipContext !== 'REAL' && params.economicContext !== 'REAL' && <p className="mutedText">{locale === 'pt' ? 'Filtros de PlayStyles selecionam apenas estilos identificados. Informação não confirmada não é tratada como ausência de PlayStyles.' : 'PlayStyle filters select identified styles only. Unconfirmed information is not treated as absence of PlayStyles.'}</p>}
      <PlayersSearch locale={locale} economicsEnabled={fc27PublicationReady(FC27_POLICY)}
        initialFcIq={params.fcIq}
        initialEconomicParams={{ economicContext: params.economicContext, minWeeklyWage: String(params.minWeeklyWage ?? ""), maxWeeklyWage: String(params.maxWeeklyWage ?? ""), minContractYear: String(params.minContractYear ?? ""), maxContractYear: String(params.maxContractYear ?? ""), minReleaseClause: String(params.minReleaseClause ?? ""), maxReleaseClause: String(params.maxReleaseClause ?? "") }}
        jointFilters={{ membershipContext: params.membershipContext, currentClub: params.currentClub, parentClub: params.parentClub, clubState: params.clubState, nationalTeam: params.nationalTeam }}
        key={query}
        playerCount={result.players.length}
        leagues={leagues}
        initialSearch={params.search ?? ""}
        initialPosition={params.position ?? ""}
        initialLeague={params.league ?? ""}
        initialPlayStyle={params.playStyle ?? ""}
        initialPlayStyleLevel={params.playStyleLevel ?? ""}
        initialMaxAge={String(params.maxAge ?? "")}
        initialMinOverall={String(params.minOverall ?? "")}
        initialMinPotential={String(params.minPotential ?? "")}
        initialMaxValue={String(params.maxValue ?? "")}
        initialMinValue={String(params.minValue ?? "")}
        initialMinPace={String(params.minPace ?? "")}
        initialMinShooting={String(params.minShooting ?? "")}
        initialMinPassing={String(params.minPassing ?? "")}
        initialMinDribbling={String(params.minDribbling ?? "")}
        initialMinDefending={String(params.minDefending ?? "")}
        initialMinPhysical={String(params.minPhysical ?? "")}
        initialSort={params.sort}
      >
        <CatalogPlayerCards locale={locale} players={result.players} catalogContext={query} />
      </PlayersSearch>
      <CatalogPagination locale={locale} {...result} href={createPageHref} label={t(locale, "Paginação de jogadores")} />
      <RecentPlayers locale={locale} />
    </main>
  )
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/jogadores", t(locale, "Jogadores"), false)
}
