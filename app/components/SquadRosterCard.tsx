"use client"
import Link from "next/link"
import type { Locale } from "../../lib/i18n"
import { FC_IQ_CODES } from "../../lib/fcIq"
import { englishFcIqRole } from "../../lib/i18n/fcIq"
import { displayPosition } from "../../lib/i18n/presentation"
import { preferredSquadRole } from "../../lib/squadBuilder"
import { playerProfileHref, relatedPlayersHref } from "../../lib/connectedNavigation"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"
import type { SquadMember } from "../../lib/squadPlanning"
import FcIqRoleLinks from "./FcIqRoleLinks"
import PlayerImage from "./PlayerImage"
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
export default function SquadRosterCard({player, slug, locale, code, selected, departure, targetPosition, choosing, loading=false, disabled=false, inspect, edit}: {
  player?: SquadMember; slug: string; locale: Locale; code?: number; selected: boolean; departure?: boolean; targetPosition?: string; choosing?: boolean; loading?:boolean; disabled?:boolean; inspect: () => void; edit: () => void
}) {
  const en = locale === 'en'
  const positions = player ? [...new Set([player.position,player.secondaryPosition,...(player.secondaryPositions??[])].filter(Boolean))] as string[] : []
  if (choosing && player) return <article className="squadReserveCard" data-player-slug={slug} data-selected={selected}>
    <div className="squadCandidateIdentity">
      <button type="button" className="squadCandidateSelect" disabled={disabled} aria-pressed={selected} aria-label={(en?'Select ':'Selecionar ')+player.name} onClick={inspect}>
        <PlayerImage locale={locale} src={player.image} alt={player.name} width={44} height={44} className="squadPortrait" fallbackClassName="squadPortrait" />
        <span><strong>{player.name}</strong><small>{(selected?positions:positions.slice(0,1)).map(position=>displayPosition(position,locale)).join(' · ')} · OVR {player.baseOverall}</small>{selected && <small>{en ? "✓ Selected" : "✓ Selecionado"}</small>}</span>
      </button>
      {selected && <SquadRoleBadge player={player} position={targetPosition ?? player.position} code={code} locale={locale} />}
    </div>
  </article>
  return <article className="squadReserveCard" data-player-slug={slug} data-selected={selected} draggable={!!player&&!departure}
    onDragStart={event=>{event.dataTransfer.setData('application/x-futscout-player',slug);event.dataTransfer.effectAllowed='move'}}>
    <button type="button" className="squadReserveSelect" disabled={disabled} aria-pressed={selected} aria-label={(en?'Select ':'Selecionar ')+(player?.name??slug)} onClick={inspect}>
      {player ? <><PlayerImage locale={locale} src={player.image} alt={player.name} width={44} height={44} className="squadPortrait" fallbackClassName="squadPortrait" /><strong>{player.baseOverall}</strong></> : <span>—</span>}
    </button>
    <div className="squadReserveIdentity">{player ? <Link href={playerProfileHref(locale,slug,undefined,'ea')} prefetch={false}>{player.name}</Link> : <span>{loading?(en?'Loading player…':'Carregando jogador…'):en?'Unavailable':'Indisponível'}</span>}
      <small>{(selected ? positions : positions.slice(0,1)).map(position=>displayPosition(position,locale)).join(' · ')}</small>
      {player && selected && <SquadRoleBadge player={player} position={targetPosition ?? (code!==undefined?FC_IQ_CODES[code]?.position??player.position:player.position)} code={code} locale={locale} />}
      {selected && !choosing && <button type="button" className="squadEditPlayer" onClick={edit}>{en?'Edit':'Editar'}</button>}
    </div>
  </article>
}
