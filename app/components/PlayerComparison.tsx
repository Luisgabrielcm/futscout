import CompetitionIdentity from './CompetitionIdentity'
import Link from "next/link"
import { displayPosition } from "../../lib/i18n/presentation"
import { profilePositionFamily } from "../../lib/profileRating"
import { t, type Locale } from "../../lib/i18n"
import { playerProfileHref, relatedPlayersHref } from "../../lib/connectedNavigation"
import { OUTFIELD_GROUPS, KEEPER_FIELDS } from "../../lib/comparisonAttributes"
import { higherValue } from "../../lib/playerComparison"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import { confirmedEconomicFreeAgent, freeAgentContractLabel, zeroGameSalary } from "../../lib/publicEconomicOverlay"
import { wagePresentation } from "../../lib/wagePublication"
import { getPlayStyleVisual, styles } from "../../lib/playStyleAssets"
import { englishFcIqFocus } from "../../lib/i18n/fcIq"
import { visualText } from "../../lib/i18n/visualRevision"
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import type { ComparisonContext } from "../../lib/comparisonNavigation"
import type { SelectedPlayer } from "../../types/playerSelection"
import CountryFlag from "./CountryFlag"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"
import ClubBadge from "./ClubBadge"
import FcIqRoleLinks from "./FcIqRoleLinks"
import PlayStyleIcon from "./PlayStyleIcon"
import ComparisonRadar from "./ComparisonRadar"
import RealComparisonStatistics from "./RealComparisonStatistics"
import EaAvailability from "./EaAvailability"
import SaveComparison from './accounts/SaveComparison'

export default function PlayerComparison({ locale = "pt", players, context = "GAME", catalog }: {
  locale?: Locale; players: [SelectedPlayer, SelectedPlayer]; context?: ComparisonContext; catalog?: string
}) {
  const language = locale === "pt" ? 0 : 1
  const attributes = context === "GAME" && players.some(player => player.position !== "GOL") ? OUTFIELD_GROUPS : []
  const keepers = context === "GAME" && players.some(player => player.position === "GOL") ? KEEPER_FIELDS : []
  const freeAgents = players.map(player => confirmedEconomicFreeAgent(player, context))
  const colors = ["var(--green)", "var(--beige-light)"]
  const fields: { key: string; label: string; value: (p: SelectedPlayer) => number | null }[] = [
    ...attributes.map(group => ({ key: group.key, label: group.title[language],
      value: (p: SelectedPlayer) => p.position === "GOL" ? null : p.attributes?.[group.key] ?? null })),
    ...keepers.map(([key, pt, en]) => ({ key: "gk-" + key, label: language ? en : pt,
      value: (p: SelectedPlayer) => p.position !== "GOL" ? null : p.goalkeeperAttributes?.[key] ?? null })),
  ]
  const radar = (goalkeeper: boolean) => {
    const group = fields.filter(field => field.key.startsWith("gk-") === goalkeeper)
    if (!group.length) return null
    return <ComparisonRadar locale={locale} labels={group.map(field => field.label)} series={players.flatMap((player, index) =>
      (player.position === "GOL") !== goalkeeper ? [] : [{ name: player.name, color: colors[index], values: group.map(field => field.value(player)) }])} />
  }
  const valueRow = (key: string, label: string, values: (number | null)[]) => {
    const [a,b] = values
    const winner = higherValue(a,b)
    return <tr key={key}><th scope="row">{label}</th>{values.map((value,index) => <td key={players[index].id}
      className={winner === index ? "comparisonHigher" : undefined}>{value ?? "—"}{winner === index && <span className="srOnly" aria-label={t(locale, "Maior valor")} />}</td>)}</tr>
  }
  const economicRow = (label: string, values: (string | number | null | undefined)[]) =>
    <tr className="economicComparisonRow"><th scope="row" className="economicLabel">{label}</th>
      {values.map((value,index) => <td key={players[index].id} className="economicValue">{value ?? "—"}</td>)}</tr>
  const economic = (player: SelectedPlayer, index: number, field: "market" | "salary" | "contract" | "clause") => {
    if (freeAgents[index]) return field === "contract" ? freeAgentContractLabel(locale) : formatCompactCurrency(0,locale)
    if (field === "market") return formatCompactCurrency(player.marketValue ??
      (context === "REAL" ? player.reviewedRealMarket?.value : player.gameMarketReference?.value) ?? "—", locale)
    const cell = player.careerEconomicCells?.[field]?.value
    if (field === "contract") return cell
    if (field === "salary") {
      const wage = context === "GAME" ? wagePresentation(player.wage, player.id, locale)?.value : undefined
      return formatCompactCurrency(zeroGameSalary(player, context) ? 0 : withoutWeeklyUnit(cell ?? wage) ?? cell ?? wage ?? "—", locale)
    }
    return formatCompactCurrency(cell ?? "—", locale)
  }
  const compareAttributes = locale === "pt" ? "Atributos individuais" : "Individual attributes"

  return <section className="comparisonPanel" aria-label={t(locale, "Comparação de dois jogadores")}>
    <SaveComparison locale={locale} players={players.map(x=>x.slug)} context={context}/>
    {context === "GAME" && <div className="comparisonRadarGrid">{radar(false)}{radar(true)}</div>}
    <table className="comparisonTable">
      <thead><tr><th scope="col">{t(locale, "Indicador")}</th>
        {players.map((player, index) => <th scope="col" key={player.id}>
          <PlayerImage locale={locale} src={player.image} alt={player.name} className="comparisonPhoto" fallbackClassName="comparisonPhoto directoryBadgeFallback" />
          <Link prefetch={false} href={playerProfileHref(locale, player.slug, catalog, context === "REAL" ? "real" : "ea")}>{player.name}</Link>
          {context === "GAME" && <EaAvailability availability={player.eaAvailability} locale={locale} />}
          <span className="comparisonClub">{!freeAgents[index] && player.club && <ClubBadge locale={locale} name={player.club} asset={player.clubAsset} src={player.clubImageUrl} size="small" />}{freeAgents[index] ? (language ? "Free agent" : "Agente livre") : player.club ?? "—"}</span>
          <span>{[...new Set([player.position, ...(player.secondaryPositions ?? []), ...(player.secondaryPosition ? [player.secondaryPosition] : [])])].map(position => <span key={position} className="positionText" data-position-family={profilePositionFamily(position)}>{displayPosition(position, locale)} </span>)}{!freeAgents[index] && player.clubShirtNumber !== undefined && (" · #" + player.clubShirtNumber)}</span>
          <CountryFlag locale={locale} country={player.nationality ?? null} game={context === "GAME"} navigation={context} showConfederation />
          {!freeAgents[index] && player.league && <div className="cardTeamLeague"><CompetitionIdentity locale={locale} name={player.league} asset={player.leagueAsset}/></div>}
        </th>)}</tr></thead>
      <tbody>
        {context === "GAME" ? valueRow("age", t(locale,"Idade"), players.map(player => player.age)) : economicRow(t(locale,"Idade"),players.map(player=>player.age))}
        {context === "GAME" && <>{valueRow("overall", "OVR EA", players.map(player => player.baseOverall))}
        {players.some(player => player.dynamicOverall !== null) && valueRow("dynamic", "OVR FutScout", players.map(player => player.dynamicOverall))}
        {valueRow("potential", t(locale,"Potencial"), players.map(player => player.potential))}</>}
        {economicRow(visualText(locale, "marketValue"), players.map((player,index) => economic(player,index,"market")))}
        {economicRow(visualText(locale, "weeklySalary"), players.map((player,index) => economic(player,index,"salary")))}
        {economicRow(visualText(locale, "contractUntil"), players.map((player,index) => economic(player,index,"contract")))}
        {economicRow(visualText(locale, "releaseClause"), players.map((player,index) => economic(player,index,"clause")))}
        {fields.map(field => valueRow(field.key, field.label, players.map(field.value)))}
        {context === "GAME" && <><tr><th scope="row">PlayStyles · EA FC</th>{players.map(player => <td key={player.id}>{player.playStyles?.length ?
          <ul className="comparisonTacticalList">{player.playStyles.map(style => {
            const visual = getPlayStyleVisual(style, locale)
            const label = visual.displayName + (visual.isPlus ? " · PlayStyle+" : "")
            return <li key={style.id}>
              {visual.iconSrc && <PlayStyleIcon locale={locale} playStyle={style} />}
              {styles.some(item => item.key === style.id)
                ? <Link prefetch={false} href={relatedPlayersHref(locale,{ membershipContext:context, playStyle:style.id, playStyleLevel:visual.isPlus ? "plus" : undefined })}>{label}</Link> : label}
            </li>
          })}</ul> : player.playStyleAvailability?.status === "NONE_CONFIRMED" ? (language ? "No PlayStyles" : "Sem PlayStyles")
            : player.playStyleAvailability?.status === "NONE_INFERRED" ? (language ? "None identified" : "Nenhum identificado") : "—"}</td>)}</tr>
        <tr><th scope="row">FC IQ · EA FC</th>{players.map(player => <td key={player.id}>{player.fcIq?.roles.length ?
          <ul className="comparisonRoleList">{player.fcIq.roles.map(role => <li key={role.code}>
            {displayPosition(role.position, locale)} · <FcIqRoleLinks role={role} locale={locale} context={context} />
            {!!role.availableFocuses?.length && <small>{role.availableFocuses.map(focus => language ? englishFcIqFocus(focus) : focus).join(" · ")}</small>}
          </li>)}</ul> : player.fcIq?.status === "NO_SPECIALIZATION" ? (language ? "No specialization" : "Sem especialização")
            : player.fcIq?.status === "WITHHELD_CONFLICT" ? (language ? "Identity under review" : "Identidade em revisão") : "—"}</td>)}</tr>
        </>}
      </tbody>
    </table>
    {context === "REAL" && <RealComparisonStatistics locale={locale} players={[{id:players[0].id,name:players[0].name,position:players[0].position,rows:players[0].realStatistics??[]},{id:players[1].id,name:players[1].name,position:players[1].position,rows:players[1].realStatistics??[]}]} />}
    {attributes.length > 0 && players.some(player => player.individualAttributes) && <details className="comparisonDetails">
      <summary>{compareAttributes} · EA FC</summary>
      <table className="comparisonTable">
        <thead><tr><th scope="col">{compareAttributes}</th>{players.map(player => <th scope="col" key={player.id}>{player.name}</th>)}</tr></thead>
        {attributes.map(group => <tbody key={group.key}>
          <tr><th colSpan={3} scope="rowgroup">{group.title[language]}</th></tr>
          {group.fields.map(([field, pt, en]) => valueRow(field, language ? en : pt,
            players.map(player => player.position === "GOL" ? null : player.individualAttributes?.[field] ?? null)))}
        </tbody>)}
      </table>
    </details>}
    <div className="comparisonActionGrid">
      {players.map(player => <section key={player.id} aria-label={t(locale, "actionsFor", { name: player.name })}>
        <h2>{player.name}</h2><PlayerActions locale={locale} slug={player.slug} name={player.name} />
      </section>)}
    </div>
  </section>
}
