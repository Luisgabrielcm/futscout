import Link from "next/link"
import { displayPosition } from "../../lib/i18n/presentation"
import { t, type Locale } from "../../lib/i18n"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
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
import PlayerActions from "./PlayerActions"
import FcIqRoleLinks from "./FcIqRoleLinks"
import PlayStyleIcon from "./PlayStyleIcon"
import ComparisonRadar from "./ComparisonRadar"
import RealComparisonStatistics from "./RealComparisonStatistics"
import layout from './ComparisonFlow.module.css'

export default function PlayerComparison({ locale = "pt", players, context = "GAME" }: {
  locale?: Locale; players: [SelectedPlayer, SelectedPlayer]; context?: ComparisonContext; catalog?: string
}) {
  const language = locale === "pt" ? 0 : 1, pt = locale === 'pt'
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
    const winner = higherValue(values[0], values[1])
    const cell = (index: number) => <td className={winner === index ? "comparisonHigher" : undefined}>{values[index] ?? "—"}
      {winner === index && <span className="srOnly" aria-label={t(locale, "Maior valor")} />}</td>
    return <tr key={key} data-indicator={key}>{cell(0)}<th scope="row">{label}</th>{cell(1)}</tr>
  }
  const economicRow = (key: string, label: string, values: (string | number | null | undefined)[], metadata = false) =>
    <tr key={key} data-indicator={key} className="economicComparisonRow"><td className="economicValue">{values[0] ?? "—"}</td>
      <th scope="row" className={metadata ? 'economicLabel' : undefined}>{label}</th><td className="economicValue">{values[1] ?? "—"}</td></tr>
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
  const tableHead = <thead className="srOnly"><tr><th scope="col">{players[0].name}</th>
    <th scope="col">{t(locale, "Indicador")}</th><th scope="col">{players[1].name}</th></tr></thead>
  const tableClass = 'comparisonTable ' + layout.metricTable
  const playStyles = (player: SelectedPlayer) => player.playStyles?.length ?
    <ul className="comparisonTacticalList">{player.playStyles.map(style => {
      const visual = getPlayStyleVisual(style, locale)
      const label = visual.displayName + (visual.isPlus ? " · PlayStyle+" : "")
      return <li key={style.id}>
        {visual.iconSrc && <PlayStyleIcon locale={locale} playStyle={style} />}
        {styles.some(item => item.key === style.id)
          ? <Link prefetch={false} href={relatedPlayersHref(locale,{ membershipContext:context, playStyle:style.id, playStyleLevel:visual.isPlus ? "plus" : undefined })}>{label}</Link> : label}
      </li>
    })}</ul> : player.playStyleAvailability?.status === "NONE_CONFIRMED" ? (language ? "No PlayStyles" : "Sem PlayStyles")
      : player.playStyleAvailability?.status === "NONE_INFERRED" ? (language ? "None identified" : "Nenhum identificado") : "—"
  const fcIq = (player: SelectedPlayer) => player.fcIq?.roles.length ?
    <ul className="comparisonRoleList">{player.fcIq.roles.map(role => <li key={role.code}>
      {displayPosition(role.position, locale)} · <FcIqRoleLinks role={role} locale={locale} context={context} />
      {!!role.availableFocuses?.length && <small>{role.availableFocuses.map(focus => language ? englishFcIqFocus(focus) : focus).join(" · ")}</small>}
    </li>)}</ul> : player.fcIq?.status === "NO_SPECIALIZATION" ? (language ? "No specialization" : "Sem especialização")
      : player.fcIq?.status === "WITHHELD_CONFLICT" ? (language ? "Identity under review" : "Identidade em revisão") : "—"

  return <section className="comparisonPanel" aria-label={t(locale, "Comparação de dois jogadores")}>
    <table className={tableClass} data-comparison-main>
      <caption className="srOnly">{players[0].name} / {players[1].name}</caption>
      {tableHead}
      <tbody>
        {context === "GAME" && <>{valueRow("overall", "OVR EA", players.map(player => player.baseOverall))}
          {valueRow("potential", t(locale,"Potencial"), players.map(player => player.potential))}
          {players.some(player => player.dynamicOverall !== null) && valueRow("dynamic", "OVR FutScout", players.map(player => player.dynamicOverall))}</>}
        {economicRow("age", t(locale,"Idade"), players.map(player=>player.age))}
        {economicRow("market", visualText(locale,"marketValue"), players.map((player,index)=>economic(player,index,"market")))}
        {economicRow("salary", visualText(locale,"weeklySalary"), players.map((player,index)=>economic(player,index,"salary")))}
        {fields.map(field=>valueRow(field.key,field.label,players.map(field.value)))}
      </tbody>
    </table>
    {context === "REAL" && <details className={layout.details} data-comparison-section="statistics">
      <summary>{pt ? 'Estatísticas da Vida Real' : 'Real-life statistics'}</summary>
      <RealComparisonStatistics locale={locale} players={[{id:players[0].id,name:players[0].name,position:players[0].position,rows:players[0].realStatistics??[]},{id:players[1].id,name:players[1].name,position:players[1].position,rows:players[1].realStatistics??[]}]} />
    </details>}
    {context === "GAME" && <>
      <details className={layout.details} data-comparison-section="radar"><summary>{pt ? 'Radar de atributos' : 'Attribute radar'}</summary>
        <div className="comparisonRadarGrid">{radar(false)}{radar(true)}</div>
      </details>
      <details className={layout.details} data-comparison-section="attributes"><summary>{pt ? 'Atributos individuais' : 'Individual attributes'}</summary>
        <table className={tableClass}>{tableHead}
          {attributes.map(group=><tbody key={group.key}>
            <tr><th colSpan={3} scope="rowgroup">{group.title[language]}</th></tr>
            {group.fields.map(([field,pt,en])=>valueRow(field,language ? en : pt,players.map(player=>player.position==="GOL" ? null : player.individualAttributes?.[field]??null)))}
          </tbody>)}
          {keepers.length>0&&<tbody><tr><th colSpan={3} scope="rowgroup">{pt ? 'Goleiros' : 'Goalkeepers'}</th></tr>
            {fields.filter(field=>field.key.startsWith('gk-')).map(field=>valueRow(field.key,field.label,players.map(field.value)))}
          </tbody>}
        </table>
      </details>
      <details className={layout.details} data-comparison-section="playstyles"><summary>{pt ? 'PlayStyles e PlayStyles+' : 'PlayStyles and PlayStyles+'}</summary>
        <table className={tableClass}>{tableHead}<tbody><tr><td>{playStyles(players[0])}</td><th scope="row">PlayStyles · EA FC</th><td>{playStyles(players[1])}</td></tr></tbody></table>
      </details>
      <details className={layout.details} data-comparison-section="fciq"><summary>FC IQ</summary>
        <table className={tableClass}>{tableHead}<tbody><tr><td>{fcIq(players[0])}</td><th scope="row">FC IQ · EA FC</th><td>{fcIq(players[1])}</td></tr></tbody></table>
      </details>
    </>}
    <details className={layout.details} data-comparison-section="contract"><summary>{pt ? 'Informações contratuais' : 'Contract information'}</summary>
      <table className={tableClass}>{tableHead}<tbody>
        {economicRow("contract",visualText(locale,"contractUntil"),players.map((player,index)=>economic(player,index,"contract")),true)}
        {economicRow("clause",visualText(locale,"releaseClause"),players.map((player,index)=>economic(player,index,"clause")),true)}
      </tbody></table>
    </details>
    <details className={layout.details} data-comparison-section="actions"><summary>{pt ? 'Ações dos jogadores' : 'Player actions'}</summary>
      <div className="comparisonActionGrid">{players.map(player=><section key={player.id} aria-label={t(locale,"actionsFor",{name:player.name})}>
        <h2>{player.name}</h2><PlayerActions locale={locale} slug={player.slug} name={player.name}/></section>)}</div>
    </details>
  </section>
}
