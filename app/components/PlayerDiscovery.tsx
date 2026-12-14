import Link from "next/link"
import type { Locale } from "../../lib/i18n"
import { discoveryText } from "../../lib/i18n/playerDiscovery"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"
import type { GetPlayersParams } from "../../lib/playerCatalogParams"
import type { Player } from "../../types/player"
import type { CareerEconomicView } from "../../lib/fc27Economics"
import { englishFcIqRole } from "../../lib/i18n/fcIq"

// Links reuse the bounded catalog reader; no extra profile queries or invented
// similarity scores. The catalog position filter includes secondary positions.
export default function PlayerDiscovery({ locale, position, leagueSlug, player, gameEconomics }: {
  locale: Locale; position: string; leagueSlug?: string | null
  player?: Player; gameEconomics?: CareerEconomicView
}) {
  const { position: validPosition } = parsePlayerCatalogParams({ position })
  if (!validPosition) return null
  const options = [
    { key: "position", filters: { position: validPosition } },
    { key: "youth", filters: { position: validPosition, maxAge: 21, sort: "potential-desc" as const } },
    ...(leagueSlug ? [{ key: "league" as const, filters: { position: validPosition, league: leagueSlug } }] : []),
  ] as const
  const paths: { key: string; label: string; hint: string; filters: GetPlayersParams }[] = options.map(option => ({
    ...option, label: discoveryText(locale, option.key), hint: discoveryText(locale, `${option.key}Hint`),
  }))
  const salary = gameEconomics?.salary
  if (salary?.currency === "EUR" && salary.period === "WEEK" && Number.isFinite(salary.amount) && salary.amount > 1)
    paths.push({ key: "wage", label: locale === "pt" ? "Menor salário semanal" : "Lower weekly wage",
      hint: locale === "pt" ? "Game · EUR por semana · mesma posição" : "Game · EUR per week · same position",
      filters: { position: validPosition, economicContext: "GAME", maxWeeklyWage: Math.ceil(salary.amount) - 1, sort: "wage-asc" } })
  // Real market references remain in their original economic context.
  if (player?.economicMarketValue && player.marketCurrency === "EUR" &&
      Number.isFinite(player.marketValue) && (player.marketValue ?? 0) > 1)
    paths.push({ key: "value", label: locale === "pt" ? "Menor valor de mercado" : "Lower market value",
      hint: locale === "pt" ? "Vida Real · referências em EUR · mesma posição" : "Real Life · EUR references · same position",
      filters: { position: validPosition, economicContext: "REAL", maxValue: Math.ceil(player.marketValue!) - 1, sort: "value-asc" } })
  if (player?.fcIq?.status === "SPECIALIZED") {
    const role = [...player.fcIq.roles].sort((a, b) => a.code - b.code)[0]
    if (role) paths.push({ key: "role", label: locale === "pt" ? "Função FC IQ em comum" : "Shared FC IQ role",
      hint: locale === "pt" ? role.name : englishFcIqRole(role.name, role.position),
      filters: { fcIq: role.code, membershipContext: "GAME" } })
  }
  return <section className="playerDiscovery" aria-labelledby="player-discovery-title">
    <h2 id="player-discovery-title">{discoveryText(locale, "title")}</h2>
    <p>{discoveryText(locale, "intro")}</p>
    <div className="playerDiscoveryGrid">
      {paths.map(({ key, filters, label, hint }) => <Link prefetch={false} key={key} href={relatedPlayersHref(locale, { ...filters, excludeSlug: player?.slug })}
        className="playerDiscoveryCard" data-growth-event={`discovery_${key}`}>
        <strong>{label}</strong>
        <span>{hint}</span>
        <small>{discoveryText(locale, "open")}</small>
      </Link>)}
    </div>
  </section>
}
