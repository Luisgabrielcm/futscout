"use client"
import Link from "next/link"
import type { Locale } from "../../lib/i18n"
import { FC_IQ_CODES } from "../../lib/fcIq"
import type { SquadFcIqRole } from "../../lib/squadFcIq"
import type { ScoutContext } from "../../lib/scoutWorkspace"
import { englishFcIqRole } from "../../lib/i18n/fcIq"
import { displayPosition } from "../../lib/i18n/presentation"
import { preferredSquadRole } from "../../lib/squadBuilder"
import { profilePositionFamily } from "../../lib/profileRating"
import { playerProfileHref, relatedPlayersHref } from "../../lib/connectedNavigation"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"
import type { SquadMember } from "../../lib/squadPlanning"
import FcIqRoleLinks from "./FcIqRoleLinks"
import PlayerImage from "./PlayerImage"
import SquadRating from "./SquadRating"
import styles from "./SquadRosterCard.module.css"
export function availableSquadRoles(player: SquadMember): SquadFcIqRole[] {
  if (player.fcIq?.status !== "SPECIALIZED") return []
  const roles = new Map<string, SquadFcIqRole>()
  for (const role of player.fcIq.roles) {
    if (role.familiarity !== "+" && role.familiarity !== "++") continue
    const key = role.position + ":" + role.name, previous = roles.get(key)
    if (!previous || role.familiarity.length > previous.familiarity.length) roles.set(key, role)
  }
  return [...roles.values()]
}
function ReserveRoles({ player, locale, context }: { player: SquadMember; locale: Locale; context: ScoutContext }) {
  const en = locale === "en", roles = availableSquadRoles(player)
  const list = <ul className={styles.roleList}>{roles.map(role => <li key={role.position + role.name}>
    <strong className="squadPosition" data-position-family={profilePositionFamily(role.position)}>{displayPosition(role.position, locale)}</strong> <FcIqRoleLinks role={role} locale={locale} context={context} />
  </li>)}</ul>
  if (!roles.length) return null
  return <section className={styles.roles} aria-label={en ? "FC IQ roles · EA FC" : "Funções FC IQ · EA FC"}>
    {roles.length > 3 ? <details><summary>{en ? "View roles" : "Ver funções"} ({roles.length})</summary>{list}</details> : list}
    {!!(player.fcIq?.unresolvedCount ?? player.fcIq?.unresolved?.length) && roles.length > 0 && <p>{en ? "Some roles are not informed." : "Algumas funções não estão informadas."}</p>}
  </section>
}
export function nativeSquadRole(player: SquadMember, name: string, position: string) {
  return [...(player.fcIq?.roles ?? [])].filter(role => role.name === name && role.position === position).sort((a,b) => b.familiarity.length - a.familiarity.length)[0]
}
export function SquadRoleBadge({ player, position, code, locale }: {player: SquadMember; position: string; code?: number; locale: Locale}) {
  const selected = code ?? preferredSquadRole(player,position), role = selected === undefined ? undefined : FC_IQ_CODES[selected]
  if (!role || role.position !== position) return null
  const native = nativeSquadRole(player,role.name,position)
  return <small className="squadRoleBadge">{native ? <FcIqRoleLinks role={native} locale={locale} context="GAME" />
    : <Link prefetch={false} href={relatedPlayersHref(locale,{ membershipContext:'GAME', position:parsePlayerCatalogParams({position}).position, fcIq:selected, fcIqLevel:'normal' })}>{locale==='en'?englishFcIqRole(role.name,position):role.name}</Link>}</small>
}
export default function SquadRosterCard({player, slug, locale, context="GAME", code, selected, departure, targetPosition, choosing, loading=false, disabled=false, inspect, edit}: {
  player?: SquadMember; slug: string; locale: Locale; context?: ScoutContext; code?: number; selected: boolean; departure?: boolean; targetPosition?: string; choosing?: boolean; loading?:boolean; disabled?:boolean; inspect: () => void; edit: () => void
}) {
  const en = locale === 'en'
  const positions = player ? [...new Set([player.position,player.secondaryPosition,...(player.secondaryPositions??[])].filter(Boolean))] as string[] : []
  if (choosing && player) return <article className="squadReserveCard" data-player-slug={slug} data-selected={selected}>
    <div className="squadCandidateIdentity">
      <button type="button" className="squadCandidateSelect" disabled={disabled} aria-pressed={selected} aria-label={(en?'Select ':'Selecionar ')+player.name} onClick={inspect}>
        <PlayerImage locale={locale} src={player.image} alt={player.name} width={44} height={44} className="squadPortrait" fallbackClassName="squadPortrait" />
        <span><strong>{player.name}</strong><small>{(selected?positions:positions.slice(0,1)).map(position=><span key={position} className="positionText" data-position-family={profilePositionFamily(position)}>{displayPosition(position,locale)} </span>)} · OVR {player.baseOverall}</small>{selected && <small>{en ? "✓ Selected" : "✓ Selecionado"}</small>}</span>
      </button>
      {selected && <SquadRoleBadge player={player} position={targetPosition ?? player.position} code={code} locale={locale} />}
    </div>
  </article>
  const planned = code === undefined ? undefined : FC_IQ_CODES[code]
  return <article className={`squadReserveCard ${styles.card}`} data-player-slug={slug} data-selected={selected} aria-busy={loading} draggable={!!player&&!departure}
    onDragStart={event=>{event.dataTransfer.setData('application/x-futscout-player',slug);event.dataTransfer.effectAllowed='move'}}>
    <button type="button" className="squadReserveSelect" disabled={disabled} aria-pressed={selected} aria-label={(en?'Select ':'Selecionar ')+(player?.name??slug)} onClick={inspect}>
      {player ? <PlayerImage locale={locale} src={player.image} alt={player.name} width={44} height={44} className="squadPortrait" fallbackClassName="squadPortrait" /> : <span>{loading ? "…" : "—"}</span>}
    </button>
    <div className={`squadReserveIdentity ${styles.identity}`}>{player ? <Link href={playerProfileHref(locale,slug,undefined,context === "REAL" ? "real" : "ea")} prefetch={false}>{player.name}</Link> : <span>{loading?(en?'Loading player…':'Carregando jogador…'):en?'Unavailable':'Indisponível'}</span>}
      <div className={styles.ratings}><SquadRating label="OVR" value={player?.baseOverall} loading={!player && loading} /><SquadRating label={en ? "Potential" : "Potencial"} value={player?.potential} plain loading={!player && loading} /></div>
      <div className={styles.positions} aria-label={en ? "Confirmed positions" : "Posições confirmadas"}>{positions.map((position,index)=>index===0
        ? <strong className="squadPosition" data-position-family={profilePositionFamily(position)} key={position} title={en ? "Primary position" : "Posição principal"}>{displayPosition(position,locale)}</strong>
        : <span className="squadPosition" data-position-family={profilePositionFamily(position)} key={position}>{displayPosition(position,locale)}</span>)}</div>
      {player && <ReserveRoles player={player} locale={locale} context={context} />}
      {planned && <p className={styles.planned}><span>{en ? "Planned role" : "Função no planejamento"}</span><strong><span className="positionText" data-position-family={profilePositionFamily(planned.position)}>{displayPosition(planned.position,locale)}</span> · {en ? englishFcIqRole(planned.name,planned.position) : planned.name}</strong></p>}
      {player && loading && <small role="status">{en ? "Updating player…" : "Atualizando jogador…"}</small>}
      {selected && !choosing && <button type="button" className="squadEditPlayer" onClick={edit}>{en?'Edit':'Editar'}</button>}
    </div>
  </article>
}
