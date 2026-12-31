import Link from "next/link"
import { ALTERNATIVE_MODES, compareHref, replaceComparisonPlayer, type AlternativeMode, type ComparisonContext } from "../../lib/comparisonNavigation"
import type { Locale } from "../../lib/i18n"
import { getPlayerAlternatives } from "../../services/playerAlternatives.server"
import type { Player } from "../../types/player"
import PlayerCard from "./PlayerCard"
import PlayerCollection from "./PlayerCollection"
import type { CollectionPlayer } from "../../lib/playerCollection"

const labels = {
  similar: ["Semelhantes", "Similar"],
  cheaper: ["Mais baratos", "Cheaper"],
  younger: ["Mais jovens", "Younger"],
  potential: ["Maior potencial", "Higher potential"],
  free: ["Agentes livres", "Free agents"],
} as const
type Reference = Pick<Player, "id" | "age" | "potential" | "marketValue" | "marketValueReadState"> & { name: string; slug: string; position: string }

export default async function PlayerAlternatives({ reference, locale, context = "GAME", catalog, mode = "similar", selection, slot = 0, query, statistics, replacementName }: {
  reference: Reference; locale: Locale; context?: ComparisonContext; catalog?: string;
  mode?: AlternativeMode; selection?: string[]; slot?: number; query?: string; statistics?: {statSeason?:string;statA?:string;statB?:string;statMode?:string}
  replacementName?: string
}) {
  const players = await getPlayerAlternatives(reference, locale, context, mode)
  const comparisonHref = (player: CollectionPlayer) => selection ? selection.includes(player.slug) ? null
          : compareHref(locale, replaceComparisonPlayer(selection, selection.length < 2 ? selection.length : 1 - slot, player.slug), { context, catalog, alternatives: mode, slot, ...statistics })
          : undefined
  const language = locale === "pt" ? 0 : 1
  const current = selection ?? [reference.slug]
  const tabs = ALTERNATIVE_MODES.map(key => <Link key={key} prefetch={false}
    aria-current={mode === key ? "page" : undefined}
    href={compareHref(locale, current, { context, catalog, alternatives: key, slot, query, ...statistics }) + "#alternatives"}>{labels[key][language]}</Link>)
  return <section id="alternatives" className="profileSection comparisonAlternatives">
    <h2>{language ? "Player alternatives" : "Alternativas de jogadores"}{context === "REAL" && " · EA FC 27"}{selection && ` · ${reference.name}`}</h2>
    {selection?.length === 2 && replacementName && <p>{language ? `Replace ${replacementName}; ${reference.name} stays selected.` : `Troque ${replacementName}; ${reference.name} permanece selecionado.`}</p>}
    <nav className="comparisonTabs" aria-label={language ? "Alternative types" : "Tipos de alternativas"}>{tabs}</nav>
    {players.length ? <PlayerCollection locale={locale} players={players} catalog={catalog} comparisonHref={comparisonHref} comparisonReplacement={replacementName} cards={<>
      {players.map(player => <PlayerCard key={player.id} {...player} locale={locale}
        catalogContext={catalog} transferContext={context}
        club={player.club?.name ?? null} clubSlug={player.club?.slug}
        clubImageUrl={player.club?.imageUrl} clubAsset={player.club?.asset}
        comparisonHref={comparisonHref(player)} comparisonReplacement={replacementName} />)}
    </>} /> : selection && <p className="playersEmpty">{language ? "No alternatives found" : "Nenhuma alternativa encontrada"}</p>}
  </section>
}
