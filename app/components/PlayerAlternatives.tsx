import Link from "next/link"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { ALTERNATIVE_MODES, compareHref, replaceComparisonPlayer, type AlternativeMode, type ComparisonContext } from "../../lib/comparisonNavigation"
import { displayPosition } from "../../lib/i18n/presentation"
import type { Locale } from "../../lib/i18n"
import { getPlayerAlternatives } from "../../services/playerAlternatives.server"
import type { Player } from "../../types/player"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"

const labels = {
  similar: ["Semelhantes", "Similar"],
  cheaper: ["Mais baratos", "Cheaper"],
  younger: ["Mais jovens", "Younger"],
  potential: ["Maior potencial", "Higher potential"],
  free: ["Agentes livres", "Free agents"],
} as const
type Reference = Pick<Player, "id" | "age" | "potential" | "marketValue" | "marketValueReadState"> & { name: string; slug: string; position: string }

export default async function PlayerAlternatives({ reference, locale, context = "GAME", catalog, mode = "similar", selection, slot = 0, query, statistics }: {
  reference: Reference; locale: Locale; context?: ComparisonContext; catalog?: string;
  mode?: AlternativeMode; selection?: string[]; slot?: number; query?: string; statistics?: {statSeason?:string;statA?:string;statB?:string;statMode?:string}
}) {
  const players = await getPlayerAlternatives(reference, locale, context, mode)
  const language = locale === "pt" ? 0 : 1
  const current = selection ?? [reference.slug]
  const tabs = ALTERNATIVE_MODES.map(key => <Link key={key} prefetch={false}
    aria-current={mode === key ? "page" : undefined}
    href={compareHref(locale, current, { context, catalog, alternatives: key, slot, query, ...statistics }) + "#alternatives"}>{labels[key][language]}</Link>)
  return <section id="alternatives" className="profileSection comparisonAlternatives">
    <h2>{language ? "Player alternatives" : "Alternativas de jogadores"}{context === "REAL" && " · EA FC 27"}{selection && ` · ${reference.name}`}</h2>
    <nav className="comparisonTabs" aria-label={language ? "Alternative types" : "Tipos de alternativas"}>{tabs}</nav>
    {players.length ? <ul className="similarPlayersStrip">
      {players.map(player => {
        const profile = playerProfileHref(locale, player.slug, catalog, context === "REAL" ? "real" : "ea")
        return <li key={player.id} className="similarPlayer">
          <Link href={profile} prefetch={false} className="comparisonAlternativeProfile">
            <PlayerImage locale={locale} src={player.image} alt="" fallbackText="" width={48} height={48}
              className="similarPlayerPhoto" fallbackClassName="similarPlayerPhoto" />
            <strong>{player.name}</strong>
          </Link>
          <span>{[...new Set([player.position, ...player.secondaryPositions])].map(position => displayPosition(position, locale)).join(" · ")}</span>
          <dl>
            <div><dt>OVR EA</dt><dd>{player.baseOverall}</dd></div>
            <div><dt>{language ? "Potential" : "Potencial"}</dt><dd>{player.potential ?? "—"}</dd></div>
            {mode === "younger" && <div><dt>{language ? "Age" : "Idade"}</dt><dd>{player.age ?? "—"}</dd></div>}
            {mode === "cheaper" && <div><dt>{language ? "Value" : "Valor"}</dt><dd>{formatCompactCurrency(
              player.marketValue ?? player.gameMarketReference?.value ?? "—", locale)}</dd></div>}
          </dl>
          {selection ? !selection.includes(player.slug) && <Link prefetch={false} className="similarPlayerCta"
            href={compareHref(locale, replaceComparisonPlayer(selection, 1 - slot, player.slug), { context, catalog, alternatives: mode, slot, query, ...statistics })}
            aria-label={`${language ? "Compare" : "Comparar"} ${player.name}`}>{language ? "Compare" : "Comparar"} <span aria-hidden="true">→</span></Link>
            : <div className="similarPlayerCta"><PlayerActions locale={locale} slug={player.slug} name={player.name} comparisonOnly showLists={false} /></div>}
        </li>
      })}
    </ul> : selection && <p className="playersEmpty">{language ? "No alternatives found" : "Nenhuma alternativa encontrada"}</p>}
  </section>
}
