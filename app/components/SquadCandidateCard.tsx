"use client"
import type { Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"
import { profilePositionFamily } from "../../lib/profileRating"
import type { SquadMember } from "../../lib/squadPlanning"
import type { CandidateMoney } from "../../lib/squadCandidatePresentation"
import PlayerImage from "./PlayerImage"
import SquadRating from "./SquadRating"
import styles from "./SquadCandidateCard.module.css"

export function SquadCandidateMoneyValue({ money, locale }: { money: CandidateMoney | null | undefined; locale: Locale }) {
  return <><strong>{money?.value ?? "—"}</strong>{money?.estimated && <small>{locale === "en" ? "Estimated" : "Estimado"}</small>}
    {money?.gameReference && <small>{locale === "en" ? "Game reference" : "Referência do jogo"}</small>}</>
}
export default function SquadCandidateCard({ player, locale, selected, disabled, inspect }: {
  player: SquadMember; locale: Locale; selected: boolean; disabled: boolean; inspect: () => void
}) {
  const en = locale === "en", data = player.candidatePresentation
  const descriptionId = `squad-candidate-${player.slug}`
  const secondary = [...new Set([player.secondaryPosition, ...(player.secondaryPositions ?? [])])].filter((position): position is string => !!position && position !== player.position)
  const clause = data?.clause
  return <article className={styles.card} data-player-slug={player.slug} data-selected={selected}>
    <button type="button" className={styles.select} aria-pressed={selected} disabled={disabled} onClick={inspect} aria-label={(en ? "Select " : "Selecionar ") + player.name}
      aria-describedby={`${descriptionId}-identity ${descriptionId}-positions ${descriptionId}-ratings ${descriptionId}-context ${descriptionId}-finances`}>
      <span className={styles.identity} id={`${descriptionId}-identity`}>
        <PlayerImage locale={locale} src={player.image} alt={player.name} width={48} height={48} className={`squadPortrait ${styles.photo}`} fallbackClassName={`squadPortrait ${styles.photo}`} />
        <span><strong className={styles.name}>{player.name}</strong><span className={styles.age}>{player.age == null ? (en ? "Age not informed" : "Idade não informada") : en ? `${player.age} years` : `${player.age} anos`}</span>
          <span className={styles.club}>{data?.club ?? player.club ?? (en ? "Club not informed" : "Clube não informado")}</span></span>
      </span>
      <span className={styles.positions} id={`${descriptionId}-positions`} aria-label={en ? "Confirmed positions" : "Posições confirmadas"}>
        <strong className="squadPosition" data-position-family={profilePositionFamily(player.position)} title={en ? "Primary position" : "Posição principal"}>{displayPosition(player.position, locale)}</strong>
        {secondary.map(position => <span className="squadPosition" data-position-family={profilePositionFamily(position)} key={position}>{displayPosition(position, locale)}</span>)}
      </span>
      <span className={styles.ratings} id={`${descriptionId}-ratings`}><SquadRating label="OVR" value={player.baseOverall} /><SquadRating label={en ? "Potential" : "Potencial"} value={player.potential} plain /></span>
      <span className={styles.context} id={`${descriptionId}-context`}>{data?.context === "REAL" ? (en ? "Real Life · reference values" : "Vida real · valores de referência") : (en ? "GAME · reference values" : "GAME · valores de referência")}</span>
      <span className={styles.finances} id={`${descriptionId}-finances`}>
        <span><span>{en ? "Market value" : "Valor de mercado"}</span><SquadCandidateMoneyValue money={data?.market} locale={locale} /></span>
        <span><span>{en ? "Weekly salary" : "Salário semanal"}</span><SquadCandidateMoneyValue money={data?.salary} locale={locale} /></span>
        <span className={styles.clause}><span>{en ? "Release clause" : "Cláusula de rescisão"}</span>
          {clause?.state === "VALUE" ? <SquadCandidateMoneyValue money={clause.money} locale={locale} /> : <strong>{clause?.state === "NONE" ? (en ? "No clause" : "Sem cláusula") : (en ? "Clause not informed" : "Cláusula não informada")}</strong>}</span>
      </span>
      <span className={styles.selection}>{selected ? (en ? "✓ Selected" : "✓ Selecionado") : (en ? "Select candidate" : "Selecionar candidato")}</span>
    </button>
  </article>
}
