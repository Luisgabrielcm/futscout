"use client"

import Link from "next/link"
import type { Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { profilePositionFamily } from "../../lib/profileRating"
import { playerProfileHref } from "../../lib/connectedNavigation"
import type { Squad } from "../../lib/squadBuilder"
import { isSquadDeparture, type SquadMember } from "../../lib/squadPlanning"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import PlayerImage from "./PlayerImage"
import { SquadCandidateMoneyValue } from "./SquadCandidateCard"
import SquadRating from "./SquadRating"
import styles from "./SquadAllPlayers.module.css"

export default function SquadAllPlayers({squad,players,locale,loading}: {
  squad: Squad; players: readonly SquadMember[]; locale: Locale; loading: boolean
}) {
  const en = locale === "en", bySlug = new Map(players.map(player => [player.slug,player]))
  const starters = new Set(Object.values(squad.lineup))
  const slugs = [...new Set(squad.players)]
  const labels = [en ? "Player" : "Jogador", en ? "Squad status" : "No elenco", en ? "Positions" : "Posições", "OVR",
    en ? "Potential" : "Potencial", en ? "Market value" : "Valor de mercado", en ? "Weekly salary" : "Salário semanal",
    en ? "Contract until" : "Contrato até", en ? "Release clause" : "Cláusula de rescisão"]
  // References only: the same workspace membership and current batch read power
  // the pitch, reserves and this list. No second roster or economic snapshot.
  return <section className={styles.section} aria-labelledby="squad-all-title">
    <h2 id="squad-all-title">{en ? "All players" : "Todos os jogadores"} <small>{slugs.length}</small></h2>
    <p className={styles.context}>{squad.context === "REAL" ? (en ? "Real Life · reference values" : "Vida real · valores de referência") : (en ? "GAME · reference values" : "GAME · valores de referência")}</p>
    <table className={styles.table} role="table" aria-busy={loading}>
      <thead><tr role="row">{labels.map((label,i)=><th scope="col" id={"squad-all-col-"+i} key={label}>{label}</th>)}</tr></thead>
      <tbody>{slugs.map(slug=>{
        const player=bySlug.get(slug), data=player?.candidatePresentation, clause=data?.clause
        const positions=player ? [...new Set([player.position,player.secondaryPosition,...(player.secondaryPositions??[])].filter(Boolean))] as string[] : []
        const planned=squad.plans?.[slug]?.wage
        const status=isSquadDeparture(squad,slug) ? (en ? "Planned departure" : "Saída planejada") : starters.has(slug) ? (en ? "Starter" : "Titular") : (en ? "Reserve" : "Reserva")
        const missing=loading ? (en ? "Loading…" : "Carregando…") : "—"
        const cell=(index:number,children:React.ReactNode)=><td role="cell" headers={"squad-all-col-"+index}><span className={styles.mobileLabel} aria-hidden="true">{labels[index]}</span>{children}</td>
        return <tr role="row" key={slug} data-player-slug={slug}>
          <th scope="row" className={styles.identity}>
            {player ? <><PlayerImage locale={locale} src={player.image} alt={player.name} width={40} height={40} className="squadPortrait" fallbackClassName="squadPortrait" />
              <Link prefetch={false} href={playerProfileHref(locale,slug,undefined,squad.context==="REAL"?"real":"ea")}>{player.name}</Link></> : <span>{loading ? (en ? "Loading player…" : "Carregando jogador…") : (en ? "Player unavailable" : "Jogador indisponível")}<small>{slug}</small></span>}
          </th>
          {cell(1,<span>{status}</span>)}
          {cell(2,<span className={styles.positions}>{positions.map((p,i)=>i===0?<strong className="squadPosition" data-position-family={profilePositionFamily(p)} key={p}>{displayPosition(p,locale)}</strong>:<span className="squadPosition" data-position-family={profilePositionFamily(p)} key={p}>{displayPosition(p,locale)}</span>)}{!positions.length&&missing}</span>)}
          {cell(3,<SquadRating label="OVR" value={player?.baseOverall} loading={!player&&loading}/>)}
          {cell(4,<SquadRating label={en ? "Potential" : "Potencial"} value={player?.potential} plain loading={!player&&loading}/>)}
          {cell(5,!player&&loading?missing:<SquadCandidateMoneyValue money={data?.market} locale={locale}/>)}
          {cell(6,<>{!player&&loading?missing:<SquadCandidateMoneyValue money={data?.salary} locale={locale}/>} {planned&&<small className={styles.personal}>{en ? "Personal scenario" : "Cenário pessoal"}: {formatCompactCurrency(planned.amount,locale,planned.currency)} / {en ? "week" : "semana"}</small>}</>)}
          {cell(7,<><strong>{data?.contract?.value??missing}</strong>{data?.contract?.gameReference&&<small>{en ? "Game reference" : "Referência do jogo"}</small>}</>)}
          {cell(8,!player&&loading?missing:clause?.state==="VALUE"?<SquadCandidateMoneyValue money={clause.money} locale={locale}/>:<strong>{clause?.state==="NONE"?(en ? "No clause" : "Sem cláusula"):(en ? "Clause not informed" : "Cláusula não informada")}</strong>)}
        </tr>
      })}</tbody>
    </table>
  </section>
}
