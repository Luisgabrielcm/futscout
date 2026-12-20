import { displayPosition } from "../../lib/i18n/presentation"
import CountryFlag from "./CountryFlag"
import { t, localizedHref, type Locale } from "../../lib/i18n"
import EstimatedValueNote from './EstimatedValueNote'
import EaAvailability from './EaAvailability'

import Link from "next/link"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"
import type { SelectedPlayer } from "../../types/playerSelection"
import { comparisonAttribute, higherValue } from "../../lib/playerComparison"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import ClubBadge from "./ClubBadge"
import { wagePresentation } from "../../lib/wagePublication"
import { confirmedEconomicFreeAgent, freeAgentContractLabel, zeroGameFreeAgentEconomics, zeroGameSalary } from "../../lib/publicEconomicOverlay"
import { getPlayStyleVisual } from "../../lib/playStyleAssets"
import { fcIqStatusText } from '../../lib/fcIq'
import { englishFcIqRole, englishFcIqFocus } from '../../lib/i18n/fcIq'
import { playStylePresentation } from '../../lib/playStyleAvailability'
import { visualText } from "../../lib/i18n/visualRevision"
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import { EconomicDetails } from "./EconomicSummary"

export default function PlayerComparison({ locale = "pt", players }: { locale?: Locale; players: [SelectedPlayer, SelectedPlayer] }) {
  const [left, right] = players
  const goalkeeper = players.some((player) => player.position === "GOL")
  const bothGoalkeepers = players.every(player => player.position === "GOL")
  const zeroGameEconomics = players.map(player => zeroGameFreeAgentEconomics(player))
  const freeAgents = players.map(player => confirmedEconomicFreeAgent(player, 'GAME'))
  const zeroSalary = players.map(player => zeroGameSalary(player))
  const wages = players.map((player, index) => zeroSalary[index] ? null : wagePresentation(player.wage, player.id, locale))
  const rows: { label: string; values: [number | null, number | null]; currency?: boolean }[] = [
    { label: t(locale, "Idade"), values: [left.age, right.age] },
    { label: "OVR EA", values: [left.baseOverall, right.baseOverall] },
    ...(players.some((player) => player.dynamicOverall !== null)
      ? [{ label: "OVR FutScout", values: [left.dynamicOverall, right.dynamicOverall] as [number | null, number | null] }] : []),
    { label: t(locale, "Potencial"), values: [left.potential, right.potential] },
    { label: visualText(locale, "marketValue"), values: [freeAgents[0] ? 0 : left.marketValue, freeAgents[1] ? 0 : right.marketValue], currency: true },
    ...(["pace", "shooting", "passing", "dribbling", "defending", "physical"] as const).map((key, i) => ({
      label: [t(locale, "Ritmo"), t(locale, "Finalização"), t(locale, "Passe"), t(locale, "Drible"), t(locale, "Defesa"), t(locale, "Físico")][i],
      values: players.map((player) => comparisonAttribute(players, player, key)) as [number | null, number | null],
    })),
    ...(bothGoalkeepers ? (["diving", "handling", "kicking", "positioning", "reflexes"] as const).map((key, i) => ({
      label: (locale === "pt" ? ["Elasticidade", "Manejo", "Reposição", "Posicionamento", "Reflexos"] : ["Diving", "Handling", "Kicking", "Positioning", "Reflexes"])[i],
      values: players.map(player => player.goalkeeperAttributes?.[key] ?? null) as [number | null, number | null],
    })) : []),
  ]
  return <section className="comparisonPanel" aria-label={t(locale, "Comparação de dois jogadores")}>
    {goalkeeper && <p className="comparisonNotice">{locale === "pt" ? "Atributos de linha não são comparados com goleiros. Atributos específicos são comparados somente entre dois goleiros, quando disponíveis." : "Outfield attributes are not compared with goalkeepers. Goalkeeper attributes are compared only between two goalkeepers, when available."}</p>}
    <table className="comparisonTable">
      <caption>{t(locale, "Valores disponíveis · ↑ indica apenas o maior valor numérico, não uma recomendação.")}</caption>
      <thead><tr>
        <th scope="col">{t(locale, "Indicador")}</th>
        {players.map((player, index) => <th scope="col" key={player.id}>
          <PlayerImage locale={locale} src={player.image} alt={player.name} className="comparisonPhoto" fallbackClassName="comparisonPhoto directoryBadgeFallback" />
          <Link href={localizedHref(locale, `/jogadores/${encodeURIComponent(player.slug)}`)}>{player.name}</Link>
          <EaAvailability availability={player.eaAvailability} locale={locale} />
          <span className="comparisonClub">{!zeroGameEconomics[index] && player.club && <ClubBadge locale={locale} name={player.club} asset={player.clubAsset} src={player.clubImageUrl} size="small" />}{zeroGameEconomics[index] ? locale === "pt" ? "Agente livre" : "Free agent" : player.club ?? t(locale, "Sem clube")}</span><span>{[...new Set([player.position, ...(player.secondaryPositions ?? []), ...(player.secondaryPosition ? [player.secondaryPosition] : [])])].map(position => displayPosition(position, locale)).join(" · ")}{!zeroGameEconomics[index] && player.clubShirtNumber !== undefined && (" · #" + player.clubShirtNumber)}</span><CountryFlag locale={locale} country={player.nationality ?? null} game={player.transferContext !== "REAL"} />
        </th>)}
      </tr></thead>
      <tbody>{rows.map(({ label, values, currency }) => {
        const winner = currency ? null : higherValue(...values)
        return <tr key={label} className={currency ? "economicComparisonRow" : undefined}><th scope="row" className={currency ? "economicLabel" : undefined}>{label}</th>
          {values.map((value, index) => <td key={index} className={currency ? "economicValue" : winner === index ? "comparisonHigher" : undefined}>
            {currency ? formatCompactCurrency(value ?? (players[index].transferContext !== "REAL" ? players[index].gameMarketReference?.value : null) ?? "—", locale) : value ?? "—"}
            {winner === index && <span aria-label={t(locale, "Maior valor")}> ↑</span>}
          </td>)}
        </tr>
      })}{(wages.some(Boolean) || zeroSalary.some(Boolean) || players.some(player => player.careerEconomicCells?.salary)) && <tr className="economicComparisonRow"><th className="economicLabel" scope="row">{visualText(locale, "weeklySalary")}</th>
        {wages.map((wage, index) => {
          const salary = players[index].careerEconomicCells?.salary?.value ?? wage?.value
          return <td className="economicValue" key={players[index].id} data-game-salary={zeroSalary[index] ? "zeroed" : undefined} data-game-economics={zeroGameEconomics[index] ? "free-agent-zeroed" : undefined}>
            {formatCompactCurrency(zeroSalary[index] ? 0 : withoutWeeklyUnit(salary) ?? salary ?? "—", locale)}
          </td>
        })}
      </tr>}
      {(["contract", "clause"] as const).map(field => <tr key={field} className="economicComparisonRow">
        <th className="economicLabel" scope="row">{visualText(locale, field === "contract" ? "contractUntil" : "releaseClause")}</th>
        {players.map((player, index) => <td key={player.id} className="economicValue">
          {freeAgents[index] ? (field === "contract" ? freeAgentContractLabel(locale) : formatCompactCurrency(0, locale))
            : formatCompactCurrency(player.careerEconomicCells?.[field]?.value ?? "—", locale)}
        </td>)}
      </tr>)}
      <tr><th scope="row">PlayStyles</th>{players.map(player => <td key={player.id}>{player.playStyles?.length ? player.playStyles.map(style => <div key={style.id}><strong>{getPlayStyleVisual(style, locale).displayName}{style.level === "plus" ? " · PlayStyle+" : ""}</strong>{style.sourceSnapshot && <small style={{ display: "block" }}>{locale === "pt" ? "Fonte: FC27 · elenco 1199; data não comprovada" : "Source: FC27 · roster 1199; date unverified"}</small>}</div>) : player.transferContext === 'REAL' ? locale === "pt" ? "Sem informação cadastrada" : "No registered information" : playStylePresentation(false,player.playStyleAvailability,locale).text}</td>)}</tr>
      {players.every(player => player.transferContext !== 'REAL') && <tr><th scope="row">FC IQ · Game</th>{players.map(player => <td key={player.id}>{player.fcIq?.roles.length ? player.fcIq.roles.map(role => <div key={role.code}>{role.position} · {locale === "en" ? englishFcIqRole(role.name, role.position) : role.name} {role.familiarity}{role.availableFocuses && <small style={{display:'block'}}>{locale === 'pt' ? 'Focos disponíveis: ' : 'Available focuses: '}{role.availableFocuses.map(focus => locale === 'en' ? englishFcIqFocus(focus) : focus).join(' · ')}; {locale === 'pt' ? 'atribuído: não informado' : 'assigned: unspecified'}</small>}</div>) : fcIqStatusText(player.fcIq?.status ?? 'UNAVAILABLE',locale)}{!!player.fcIq?.unresolved.length && <small>{locale === 'pt' ? ' · Interpretação parcial' : ' · Partial interpretation'}</small>}{player.fcIq?.roles[0] && <small style={{display:'block'}}>FC27 · {player.fcIq.roles[0].rosterVersion} · {player.fcIq.roles[0].evidence === 'NATIVE_ROSTER_CODE' ? (locale === 'pt' ? 'códigos nativos do elenco' : 'native roster codes') : (locale === 'pt' ? 'transcrição visual do usuário' : 'user-transcribed visual evidence')}</small>}</td>)}</tr>}
      </tbody>
    </table>
    <EconomicDetails locale={locale}>
      {players.map((player, index) => {
        if (freeAgents[index]) return null
        const market = player.marketValue === null && player.transferContext !== "REAL" ? player.gameMarketReference?.source : null
        const marketNote = EstimatedValueNote({ required: player.economicMarketValue?.noticeRequired,
          source: player.economicMarketValue, provider: player.economicMarketValue?.provider, value: player.marketValue, locale })
        const salary = !zeroSalary[index] ? player.careerEconomicCells?.salary?.source ?? wages[index]?.detail : null
        const contract = player.careerEconomicCells?.contract?.source
        const clause = player.careerEconomicCells?.clause?.source
        if (!market && !marketNote && !salary && !contract && !clause) return null
        return <section key={player.id}><strong>{player.name}</strong>{marketNote}
          {market && <small className="careerEconomicSource">{visualText(locale, "marketValue")} · {market}</small>}
          {salary && <small className="careerEconomicSource">{visualText(locale, "weeklySalary")} · {wages[index]?.label && !player.careerEconomicCells?.salary ? wages[index]?.label + " · " : ""}{salary}</small>}
          {contract && <small className="careerEconomicSource">{visualText(locale, "contractUntil")} · {contract}</small>}
          {clause && <small className="careerEconomicSource">{visualText(locale, "releaseClause")} · {clause}</small>}
        </section>
      })}
      {wages.some(Boolean) && <p>{wages.find(Boolean)?.comparisonNotice}</p>}
    </EconomicDetails>
    <div className="comparisonActionGrid">
      {players.map((player) => <section key={player.id} aria-label={t(locale, "actionsFor", { name: player.name })}>
        <h2>{player.name}</h2><PlayerActions locale={locale} slug={player.slug} name={player.name} />
      </section>)}
    </div>
  </section>
}
