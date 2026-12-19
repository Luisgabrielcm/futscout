import { t, localizedHref, type Locale } from "../../lib/i18n"
import EstimatedValueNote from './EstimatedValueNote'
import EaAvailability from './EaAvailability'

import Link from "next/link"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"
import type { SelectedPlayer } from "../../types/playerSelection"
import { comparisonAttribute, higherValue } from "../../lib/playerComparison"
import { formatCurrency, formatPublishedMoney } from "../../utils/formatCurrency"
import ClubBadge from "./ClubBadge"
import { wagePresentation } from "../../lib/wagePublication"
import { confirmedEconomicFreeAgent, freeAgentContractLabel, zeroGameFreeAgentEconomics, zeroGameSalary } from "../../lib/publicEconomicOverlay"
import { getPlayStyleVisual } from "../../lib/playStyleAssets"
import { fcIqStatusText } from '../../lib/fcIq'
import { englishFcIqRole, englishFcIqFocus } from '../../lib/i18n/fcIq'
import { playStylePresentation } from '../../lib/playStyleAvailability'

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
    { label: t(locale, "Valor de mercado"), values: [freeAgents[0] ? 0 : left.marketValue, freeAgents[1] ? 0 : right.marketValue], currency: true },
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
          <span className="comparisonClub">{!zeroGameEconomics[index] && player.club && <ClubBadge locale={locale} name={player.club} asset={player.clubAsset} size="small" />}{zeroGameEconomics[index] ? locale === "pt" ? "Agente livre" : "Free agent" : player.club ?? t(locale, "Sem clube")}</span><span>{player.position}</span>
        </th>)}
      </tr></thead>
      <tbody>{rows.map(({ label, values, currency }) => {
        const winner = higherValue(...values)
        return <tr key={label}><th scope="row">{label}</th>
          {values.map((value, index) => <td key={index} className={winner === index ? "comparisonHigher" : undefined}>
            {value === null ? "—" : currency ? formatCurrency(value, locale) : value}
            {currency && <EstimatedValueNote required={players[index].economicMarketValue?.noticeRequired} provider={players[index].economicMarketValue?.provider} value={value} locale={locale} />}
            {winner === index && <span aria-label={t(locale, "Maior valor")}> ↑</span>}
          </td>)}
        </tr>
      })}{(wages.some(Boolean) || zeroSalary.some(Boolean) || players.some(player => player.careerEconomicCells?.salary)) && <tr><th scope="row">{locale === "pt" ? "Remuneração semanal" : "Weekly remuneration"}</th>
        {wages.map((wage, index) => { const cell = players[index].careerEconomicCells?.salary; return <td key={index} data-game-salary={zeroSalary[index] ? "zeroed" : undefined} data-game-economics={zeroGameEconomics[index] ? "free-agent-zeroed" : undefined}>{zeroSalary[index] ? <strong>{formatCurrency(0, locale)}</strong> : cell ? <><strong>{formatPublishedMoney(cell.value, locale)}</strong><br /><small>{cell.source}</small></> : wage ? <><span>{wage.title}</span><br /><strong>{formatPublishedMoney(wage.value, locale)}</strong><br /><small>{wage.label}<br />{wage.detail}</small></> : "—"}</td> })}
      </tr>}
      {(["contract", "clause"] as const).map(field => <tr key={field}><th scope="row">{field === "contract" ? locale === "pt" ? "Contrato · precisão da fonte" : "Contract · source precision" : locale === "pt" ? "Cláusula de rescisão" : "Release clause"}</th>{players.map((player, index) => { const cell = player.careerEconomicCells?.[field]; return <td key={player.id}>{freeAgents[index] ? (field === 'contract' ? freeAgentContractLabel(locale) : formatCurrency(0, locale)) : cell ? <><strong>{formatPublishedMoney(cell.value, locale)}</strong><br /><small>{cell.source}</small></> : locale === "pt" ? "Desconhecido" : "Unknown"}</td> })}</tr>)}
      <tr><th scope="row">PlayStyles</th>{players.map(player => <td key={player.id}>{player.playStyles?.length ? player.playStyles.map(style => <div key={style.id}><strong>{getPlayStyleVisual(style, locale).displayName}{style.level === "plus" ? " · PlayStyle+" : ""}</strong>{style.sourceSnapshot && <small style={{ display: "block" }}>{locale === "pt" ? "Fonte: FC27 · elenco 1199; data não comprovada" : "Source: FC27 · roster 1199; date unverified"}</small>}</div>) : player.transferContext === 'REAL' ? locale === "pt" ? "Sem informação cadastrada" : "No registered information" : playStylePresentation(false,player.playStyleAvailability,locale).text}</td>)}</tr>
      {players.every(player => player.transferContext !== 'REAL') && <tr><th scope="row">FC IQ · Game</th>{players.map(player => <td key={player.id}>{player.fcIq?.roles.length ? player.fcIq.roles.map(role => <div key={role.code}>{role.position} · {locale === "en" ? englishFcIqRole(role.name, role.position) : role.name} {role.familiarity}{role.availableFocuses && <small style={{display:'block'}}>{locale === 'pt' ? 'Focos disponíveis: ' : 'Available focuses: '}{role.availableFocuses.map(focus => locale === 'en' ? englishFcIqFocus(focus) : focus).join(' · ')}; {locale === 'pt' ? 'atribuído: não informado' : 'assigned: unspecified'}</small>}</div>) : fcIqStatusText(player.fcIq?.status ?? 'UNAVAILABLE',locale)}{!!player.fcIq?.unresolved.length && <small>{locale === 'pt' ? ' · Interpretação parcial' : ' · Partial interpretation'}</small>}{player.fcIq?.roles[0] && <small style={{display:'block'}}>FC27 · {player.fcIq.roles[0].rosterVersion} · {player.fcIq.roles[0].evidence === 'NATIVE_ROSTER_CODE' ? (locale === 'pt' ? 'códigos nativos do elenco' : 'native roster codes') : (locale === 'pt' ? 'transcrição visual do usuário' : 'user-transcribed visual evidence')}</small>}</td>)}</tr>}
      </tbody>
    </table>
    {wages.some(Boolean) && <p className="comparisonNotice">{wages.find(Boolean)?.comparisonNotice}</p>}
    <div className="comparisonActionGrid">
      {players.map((player) => <section key={player.id} aria-label={t(locale, "actionsFor", { name: player.name })}>
        <h2>{player.name}</h2><PlayerActions locale={locale} slug={player.slug} name={player.name} />
      </section>)}
    </div>
  </section>
}
