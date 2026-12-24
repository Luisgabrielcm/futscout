import Link from "next/link"
import { Suspense } from "react"
import { t, localizedHref } from "../../../lib/i18n"
import { requireLocale } from "../../../lib/i18n/server"
import { localizedMetadata } from "../../../lib/i18n/metadata"
import { playerCatalogContext, playerCatalogReturnHref } from "../../../lib/connectedNavigation"
import { ALTERNATIVE_MODES, compareHref, replaceComparisonPlayer } from "../../../lib/comparisonNavigation"
import { displayPosition } from "../../../lib/i18n/presentation"
import { DirectoryNav } from "../../components/DirectoryCatalog"
import PlayerCard from "../../components/PlayerCard"
import PlayerComparison from "../../components/PlayerComparison"
import ComparisonSelection from "../../components/ComparisonSelection"
import PlayerAlternatives from "../../components/PlayerAlternatives"
import { getComparisonPlayers } from "../../../services/playerSelectionService"
import { getPlayers } from "../../../services/playerService"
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
  const path = localizedHref(locale, "/comparar")
  const requested = parsePlayersParam(params.players)
  const query = scalar(params.q)?.trim().slice(0, 120) ?? ""
  const slot = params.slot === "1" ? 1 : 0
  const mode = ALTERNATIVE_MODES.find(item => item === scalar(params.alternatives)) ?? "similar"
  const statistics = {statSeason:scalar(params.statSeason),statA:scalar(params.statA),statB:scalar(params.statB),statMode:scalar(params.statMode)}
  const state = { catalog, context, query, slot, alternatives: mode, ...statistics } as const
  const [players, results] = await Promise.all([
    getComparisonPlayers(requested, locale, context),
    query.length >= 2 ? getPlayers({ ...filters, search: query, membershipContext: context,
      economicContext: undefined, page: 1, pageSize: 10 }, { publicSearch: true, locale, skipEconomics: true }) : null,
  ])
  const slugs = players.map(player => player.slug)
  const missing = requested.filter(slug => !slugs.includes(slug))
  const reference = players[slot] ?? players[0]
  const selectedSlot = players.length === 1 && !params.slot ? 1 : slot
  const subtitle = en ? "Selected players" : "Jogadores selecionados"

  return <main className="playersPage directoryPage comparisonPage">
    <DirectoryNav locale={locale}>
      <Link prefetch={false} href={playerCatalogReturnHref(locale, catalog || new URLSearchParams({ membershipContext: context }).toString())}>
        {catalog ? t(locale, "Voltar aos resultados") : t(locale, "Jogadores")}
      </Link>
    </DirectoryNav>
    <header className="playersPageHeader"><h1>{t(locale, "Comparar jogadores")}</h1></header>
    <ComparisonSelection locale={locale} players={slugs} explicit={params.players !== undefined} context={context} catalog={catalog} />
    <nav className="comparisonTabs" aria-label={en ? "Context" : "Contexto"}>
      <Link prefetch={false} href={compareHref(locale, slugs, { ...state, context: "GAME" })} aria-current={context === "GAME" ? "page" : undefined}>EA FC 27</Link>
      <Link prefetch={false} href={compareHref(locale, slugs, { ...state, context: "REAL" })} aria-current={context === "REAL" ? "page" : undefined}>{en ? "Real life" : "Vida real"}</Link>
    </nav>
    {players.length > 0 && <ul className="comparisonSlots" aria-label={subtitle}>
      {players.map((player,index) => <li key={player.id}>
        <Link prefetch={false} href={compareHref(locale, slugs, { ...state, slot:index }) + "#comparison-picker"}>{player.name}</Link>
        <Link prefetch={false} aria-label={(en ? "Remove " : "Remover ") + player.name}
          href={compareHref(locale, slugs.filter(slug => slug !== player.slug), { ...state, slot: 0 })}>×</Link>
      </li>)}
    </ul>}
    <form action={path} method="get" id="comparison-picker" className="comparisonPicker">
      <input type="hidden" name="players" value={slugs.join(",")} />
      <input type="hidden" name="context" value={context} />
      {Object.entries(statistics).map(([key,value])=>value?<input key={key} type="hidden" name={key} value={value} />:null)}
      {catalog && <input type="hidden" name="catalog" value={catalog} />}
      {mode !== "similar" && <input type="hidden" name="alternatives" value={mode} />}
      <label className="playerSearchField">{en ? "Find a player" : "Buscar jogador"}
        <input name="q" type="search" minLength={2} maxLength={120} defaultValue={query} required />
      </label>
      {!!players.length && <label className="playerSearchField">{en ? "Slot" : "Vaga"}
        <select name="slot" defaultValue={selectedSlot}>
          {[0,1].map(index => <option key={index} value={index}>{players[index]?.name ?? (en ? "Second player" : "Segundo jogador")}</option>)}
        </select>
      </label>}
      <button type="submit" className="uiButton uiButtonPrimary">{t(locale, "Buscar")}</button>
    </form>
    {results && <ul className="comparisonPickerResults" aria-label={en ? "Search results" : "Resultados da busca"}>
      {results.players.filter(player => !slugs.includes(player.slug)).map(player => <li key={player.id}>
        <Link prefetch={false} href={compareHref(locale, replaceComparisonPlayer(slugs, selectedSlot, player.slug), state)}>
          <strong>{player.name}</strong> <span>{displayPosition(player.position, locale)} {context === "GAME" ? " · "+player.baseOverall : ""}{player.club ? " · " + player.club.name : ""}</span>
        </Link>
      </li>)}
      {results.players.every(player => slugs.includes(player.slug)) && <li>{t(locale,"Nenhum jogador encontrado")}</li>}
    </ul>}
    {missing.length > 0 && <p className="playersEmpty" role="status">{t(locale, "Jogador não encontrado:")} {missing.join(", ")}.</p>}
    {players.length === 2 ? <PlayerComparison locale={locale} players={[players[0], players[1]]} context={context} catalog={catalog} />
      : players.length === 1 ? <div className="comparisonSingle"><PlayerCard locale={locale} {...players[0]} catalogContext={catalog} /></div> : null}
    {reference && <Suspense fallback={null}>
      <PlayerAlternatives reference={reference} locale={locale} context={context} catalog={catalog}
        statistics={statistics} mode={mode} selection={slugs} slot={players.length === 2 ? slot : 0} query={query} />
    </Suspense>}
  </main>
}

export async function generateMetadata({ params }: { params?: Promise<{ locale: string }> }) {
  const locale = requireLocale((await params)?.locale ?? "pt")
  return localizedMetadata(locale, "/comparar", t(locale, "Comparar jogadores"), true)
}
