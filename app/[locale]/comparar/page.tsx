import Link from "next/link"
import { PageTrail } from '../../components/PageNavigation'
import { Suspense } from "react"
import { t } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { playerCatalogContext, playerCatalogReturnHref } from "../../../lib/connectedNavigation"
import { ALTERNATIVE_MODES, compareHref } from "../../../lib/comparisonNavigation"
import ComparisonPicker from "../../components/ComparisonPicker"
import { comparisonIdentity } from '../../../lib/comparisonFlow'
import PlayerComparison from "../../components/PlayerComparison"
import ComparisonPlayerSummary from '../../components/ComparisonPlayerSummary'
import styles from '../../components/ComparisonFlow.module.css'
import { buttonClass } from '../../components/UiButton'
import ComparisonResultsBoundary from '../../components/ComparisonResultsBoundary'
import PlayerAlternatives from "../../components/PlayerAlternatives"
import { getComparisonPlayers } from "../../../services/playerSelectionService"
import { parsePlayersParam } from "../../../lib/playerSelections"
import { parsePlayerCatalogParams, type CatalogSearchParams } from "../../../lib/playerCatalogParams"

const scalar = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value

export default async function ComparePage({ searchParams, params: routeParams }: {
  searchParams: Promise<CatalogSearchParams>; params?: Promise<{ locale: string }>
}) {
  const locale = requireLocale((await routeParams)?.locale ?? "pt")
  const en = locale === "en"
  const params = await searchParams
  const catalog = playerCatalogContext(params.catalog)
  const filters = parsePlayerCatalogParams(Object.fromEntries(new URLSearchParams(catalog)))
  const context = scalar(params.context) === "REAL" || (!params.context && filters.membershipContext === "REAL") ? "REAL" : "GAME"
  const requested = parsePlayersParam(params.players)
  const query = scalar(params.q)?.trim().slice(0, 120) ?? ""
  const slot = scalar(params.slot) === "1" ? 1 : 0
  const selectionSlot = requested.length === 1 && scalar(params.selectionSlot) === '1' ? 1 : 0
  const mode = ALTERNATIVE_MODES.find(item => item === scalar(params.alternatives)) ?? "similar"
  const statistics = {statSeason:scalar(params.statSeason),statA:scalar(params.statA),statB:scalar(params.statB),statMode:scalar(params.statMode)}
  const state = { catalog, context, query, slot, selectionSlot, alternatives: mode, ...statistics } as const
  const players = await getComparisonPlayers(requested, locale, context)
  const slugs = players.map(player => player.slug)
  const missing = requested.filter(slug => !slugs.includes(slug))
  const reference = players[slot] ?? players[0]

  return <main className={'playersPage directoryPage comparisonPage ' + styles.page}>
    <PageTrail items={[{label:t(locale,'Comparar jogadores')}]}
      fallbackHref={playerCatalogReturnHref(locale,catalog || new URLSearchParams({membershipContext:context}).toString())} />
    <header className={styles.header}><h1>{t(locale, "Comparar jogadores")}</h1>
    <nav className={'comparisonTabs ' + styles.contextTabs} aria-label={en ? "Context" : "Contexto"}>
      <Link className={buttonClass(context === 'GAME' ? 'primary' : 'ghost', 'compact')} prefetch={false} href={compareHref(locale, slugs, { ...state, context: "GAME" })} aria-current={context === "GAME" ? "page" : undefined}>EA FC 27</Link>
      <Link className={buttonClass(context === 'REAL' ? 'primary' : 'ghost', 'compact')} prefetch={false} href={compareHref(locale, slugs, { ...state, context: "REAL" })} aria-current={context === "REAL" ? "page" : undefined}>{en ? "Real life" : "Vida real"}</Link>
    </nav>
    </header>
    <ComparisonPicker locale={locale} context={context} initial={players.map(player => comparisonIdentity(player, context))}
      navigation={{ catalog, alternatives: mode, ...statistics }} initialQuery={query} explicit={params.players !== undefined} initialSingleSlot={selectionSlot}
      summaries={players.map(player => <ComparisonPlayerSummary key={player.slug} player={player} locale={locale} context={context} catalog={catalog} />)} />
    {missing.length > 0 && <p className="playersEmpty" role="status">{t(locale, "Jogador não encontrado:")} {missing.join(", ")}.</p>}
    <ComparisonResultsBoundary locale={locale} players={slugs}>
    {players.length === 2 && <section id="comparison-results" aria-label={en ? 'Comparison results' : 'Resultado da comparação'}>
      <PlayerComparison locale={locale} players={[players[0], players[1]]} context={context} catalog={catalog} />
    </section>}
    {reference && <details className={styles.details}><summary>{en ? 'Player alternatives and similar players' : 'Alternativas e jogadores semelhantes'}</summary><Suspense fallback={null}>
      <PlayerAlternatives reference={reference} locale={locale} context={context} catalog={catalog}
        statistics={statistics} mode={mode} selection={slugs} slot={players.length === 2 ? slot : 0} query={query}
        replacementName={players.length === 2 ? players[1 - slot]?.name : undefined} />
    </Suspense></details>}
    </ComparisonResultsBoundary>
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/comparar", t(locale, "Comparar jogadores"), true)
}
