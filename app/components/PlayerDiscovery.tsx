import Link from "next/link"
import type { Locale } from "../../lib/i18n"
import { discoveryText } from "../../lib/i18n/playerDiscovery"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"

// Links reuse the bounded catalog reader; no extra profile queries or invented
// similarity scores. The catalog position filter includes secondary positions.
export default function PlayerDiscovery({ locale, position, leagueSlug }: {
  locale: Locale; position: string; leagueSlug?: string | null
}) {
  const { position: validPosition } = parsePlayerCatalogParams({ position })
  if (!validPosition) return null
  const options = [
    { key: "position", filters: { position: validPosition } },
    { key: "youth", filters: { position: validPosition, maxAge: 21, sort: "potential-desc" as const } },
    ...(leagueSlug ? [{ key: "league" as const, filters: { position: validPosition, league: leagueSlug } }] : []),
  ] as const
  return <section className="playerDiscovery" aria-labelledby="player-discovery-title">
    <h2 id="player-discovery-title">{discoveryText(locale, "title")}</h2>
    <p>{discoveryText(locale, "intro")}</p>
    <div className="playerDiscoveryGrid">
      {options.map(({ key, filters }) => <Link key={key} href={relatedPlayersHref(locale, filters)}
        className="playerDiscoveryCard" data-growth-event={`discovery_${key}`}>
        <strong>{discoveryText(locale, key)}</strong>
        <span>{discoveryText(locale, `${key}Hint`)}</span>
        <small>{discoveryText(locale, "open")}</small>
      </Link>)}
    </div>
  </section>
}
