import Link from "next/link"
import { t, type Locale } from "../../lib/i18n"
import { clubText, SQUAD_SORTS } from "../../lib/i18n/clubExperience"
import { entityHref } from "../../lib/connectedNavigation"
import type { ClubRating } from "../../lib/clubRating"
import { fc27ClubGameData } from "../../lib/fc27ClubGameData"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import type { Player } from "../../types/player"
import PlayerCard from "./PlayerCard"
import PlayerCollection from "./PlayerCollection"
import CatalogViews from "./CatalogViews"
import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"
import { playerProfileHref } from "../../lib/connectedNavigation"
import { displayPosition } from "../../lib/i18n/presentation"
import type { ReactNode } from "react"
import { organizeClubPitch, groupClubSquad, uniqueClubRoster, type PitchPlayer } from "../../lib/clubPitchLayout"
import { OfficialLineupPanel } from "./OfficialLineupPanel"
import type { OfficialLineupView } from "../../types/officialLineup"
import ClubStars from './ClubStars'
import {squadSlots,type SquadSetup} from '../../lib/squadBuilder'
import TacticalPitch from './TacticalPitch'
import TacticalPlayerCard from './TacticalPlayerCard'

export function ClubRatingPanel({ locale, rating, eaTeamId }: { locale: Locale; rating?: ClubRating; eaTeamId?: string | null }) {
  void rating // Historical callers retain their contract; no FutScout rating is displayed.
  const game = fc27ClubGameData(eaTeamId)
  return <section className="clubRatingPanel" aria-label={locale==='pt'?'Indicadores GAME':'GAME indicators'}>
    <div><span>{locale === 'pt' ? 'Estrelas GAME · EA FC 27' : 'GAME stars · EA FC 27'}</span><ClubStars locale={locale} value={game.stars}/></div>
    <div><span>{locale === "pt" ? "Orçamento inicial GAME" : "Starting GAME budget"}</span><strong>{game.budgetEur === null ? "—" : formatCompactCurrency(game.budgetEur, locale)}</strong></div>
    {eaTeamId && <details className="clubGameInfo"><summary aria-label={locale === "pt" ? "Informações sobre estrelas e orçamento" : "About stars and transfer budget"}><span aria-hidden="true">ⓘ</span></summary><p>{locale === "pt" ? "Estrelas do FC27 base. Orçamento de referência para nova Carreira padrão; o saldo muda durante o jogo." : "FC27 base stars. Reference budget for a new default Career; your balance changes during play."}</p></details>}
  </section>
}

export function SquadPositionPanel({ locale, players, selectedIds, official = false, catalog }: { locale: Locale; players: PitchPlayer[]; selectedIds: ReadonlySet<string>; official?: boolean; catalog?: string }) {
  const unique = uniqueClubRoster(players)
  const groups = groupClubSquad(unique)
  return <section className="clubAllPlayers" aria-label={clubText(locale, "allPlayers")} data-roster-count={unique.length}>
    <div className="sectionTitleRow"><h2>{clubText(locale, "allPlayers")}</h2><span>{unique.length}</span></div>
    <CatalogViews locale={locale} configurableColumns={false} cardsClassName="clubPositionCards" cards={<div className="squadPositionGroups">{groups.map(group => <section key={group.key} className="squadPositionGroup" aria-label={clubText(locale, group.key)}>
      <h3>{clubText(locale, group.key)} <span>{group.players.length}</span></h3>
      <div className="playersGrid">{group.players.map(player => {
        const card = player.card
        return <div key={player.id} className="clubRosterCard" data-roster-player={player.id}>
          <div className="clubRosterStatus">{selectedIds.has(player.id) && <span className="xiMarker">{official ? (locale === "pt" ? "Titular · escalação oficial" : "Starter · official lineup") : clubText(locale, "xiMarker")}</span>}</div>
          <PlayerCard {...card} locale={locale} id={player.id} name={player.name} slug={player.slug}
            catalogContext={catalog} age={card?.age ?? null} image={card?.image ?? player.imageUrl ?? undefined}
            position={player.position} secondaryPosition={player.secondaryPosition} secondaryPositions={player.secondaryPositions}
            baseOverall={player.officialOverall} potential={player.potential} clubShirtNumber={player.clubShirtNumber}
            club={card?.club?.name ?? null} clubSlug={card?.club?.slug} clubAsset={card?.club?.asset} clubImageUrl={card?.club?.imageUrl}
            marketValue={player.marketValue === null ? null : Number(player.marketValue)} />
        </div>
      })}</div>
    </section>)}</div>} list={<table className="catalogTable"><thead><tr>
      <th scope="col">{locale === 'pt' ? 'Jogador' : 'Player'}</th><th scope="col">{locale === 'pt' ? 'Posições' : 'Positions'}</th><th scope="col">OVR EA</th><th scope="col">{locale === 'pt' ? 'Ações' : 'Actions'}</th>
    </tr></thead><tbody>{groups.flatMap(group => group.players).map(player => <tr key={player.id}>
      <th scope="row"><Link className="catalogRowIdentity" href={playerProfileHref(locale, player.slug, catalog, player.card?.transferContext === 'REAL' ? 'real' : 'ea')} prefetch={false}>
        <PlayerImage locale={locale} src={player.card?.image ?? player.imageUrl ?? undefined} alt={player.name} width={36} height={36} /><span>{player.name}</span></Link>
        {selectedIds.has(player.id) && <span className="xiMarker">{official ? (locale === 'pt' ? 'Titular · escalação oficial' : 'Starter · official lineup') : clubText(locale, 'xiMarker')}</span>}</th>
      <td>{[...new Set([player.position, ...player.secondaryPositions, ...(player.secondaryPosition ? [player.secondaryPosition] : [])])].map(position => <span key={position}>{displayPosition(position, locale)} </span>)}</td>
      <td>{player.officialOverall}</td><td><PlayerActions locale={locale} slug={player.slug} name={player.name} /></td>
    </tr>)}</tbody></table>} />
    {!unique.length && <p className="playersEmpty">{clubText(locale, "empty")}</p>}
  </section>
}

export function ClubPitch({ locale, players, information, squadHref, officialLineup, catalog, nativeSetup, showRoster = true, compact = false }: { locale: Locale; players: PitchPlayer[]; information?: ReactNode; squadHref?: string; officialLineup?: OfficialLineupView | null; catalog?: string; nativeSetup?:SquadSetup|null; showRoster?:boolean; compact?:boolean }) {
  const bySlug=new Map(players.map(player=>[player.slug,player]))
  const nativeRows=nativeSetup?squadSlots(nativeSetup.formation).map(row=>row.flatMap(slot=>{
    const player=bySlug.get(nativeSetup.lineup[slot.id]);return player?[{position:slot.position,player,primary:player.position===slot.position}]:[]
  })):null
  const completeNative=nativeRows?.flat().length===11
  const xi = officialLineup ? null : completeNative ? {formation:nativeSetup!.formation,rows:nativeRows!,selected:nativeRows!.flat(),coverage:11} : organizeClubPitch(players)
  const selectedIds = new Set(officialLineup
    ? officialLineup.startXI.flatMap(row => row.catalog ? [row.catalog.id] : [])
    : xi!.selected.map(slot => slot.player.id))
  return <section className="clubOverview">
    {officialLineup ? <OfficialLineupPanel locale={locale} lineup={officialLineup} compact={compact} /> : xi && (<div className="clubFieldPanel">
      <div className="fieldHeading"><span className="sectionEyebrow">{completeNative ? (locale==='pt'?'ESCALAÇÃO GAME':'GAME LINEUP') : (locale==='pt'?'FORMAÇÃO SUGERIDA':'SUGGESTED FORMATION')}</span><h2>{completeNative ? (locale==='pt'?'Titulares no jogo':'Game starters') : clubText(locale, "organization")} {xi.formation && <span className="xiFormation">{xi.formation}</span>}</h2></div>
      {xi.formation ? <TacticalPitch label={clubText(locale,"organization")} rows={xi.rows.map(row=>row.map(slot=>({...slot,id:slot.player.id})))} renderSlot={({player,position})=>
        <TacticalPlayerCard locale={locale} name={player.name} image={player.imageUrl} position={position} overall={player.officialOverall} href={entityHref(locale,'jogadores',player.slug)}/>
      }/> : <div className="xiUnavailable"><h3>{clubText(locale, "xiUnavailable")}</h3><p>{showRoster ? clubText(locale, "xiPartial").replace("{count}", String(xi.coverage)) : (locale==='pt'?'Consulte os jogadores disponíveis na aba Elenco.':'See available players in the Squad tab.')}</p></div>}
    </div>)}
    {showRoster && <SquadPositionPanel locale={locale} players={players} selectedIds={selectedIds} official={!!officialLineup} catalog={catalog} />}
    {squadHref && <Link className="fullSquadLink" href={squadHref}>{clubText(locale, "allSquad")} <span aria-hidden="true">↗</span></Link>}
    {information}
  </section>
}

export function SquadSort({ locale, sort, tab, search, query }: { locale: Locale; sort: string; tab?: string; search?: string; query?: URLSearchParams }) {
  const extraSort:Record<string,[string,string]>={'overall-asc':['OVR EA ↑','EA OVR ↑'],'potential-asc':['Potencial ↑','Potential ↑'],'age-desc':['Mais velhos','Oldest'],'value-asc':['Valor de mercado ↑','Market value ↑'],'wage-desc':['Salário semanal ↓','Weekly salary ↓'],'wage-asc':['Salário semanal ↑','Weekly salary ↑'],'contract-asc':['Contrato ↑','Contract ↑'],'contract-desc':['Contrato ↓','Contract ↓'],'name-desc':['Nome Z–A','Name Z–A']}
  return <form method="get" className="directoryFilters">
    {query && [...query].map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    {tab && <input type="hidden" name="tab" value={tab} />}
    <label>{t(locale, "Buscar por nome")}<input type="search" name="search" defaultValue={search} maxLength={200} /></label>
    <label>{clubText(locale, "sort")}<select name="sort" defaultValue={sort}>
      {!(SQUAD_SORTS as readonly string[]).includes(sort) && <option value={sort}>{extraSort[sort]?.[locale==='pt'?0:1] ?? (locale==='pt'?'Ordenação selecionada':'Selected order')}</option>}
      {SQUAD_SORTS.map(value => <option key={value} value={value}>{clubText(locale, value)}</option>)}
    </select></label><button type="submit" className="uiButton uiButtonPrimary">{t(locale, "Buscar")}</button>
  </form>
}

export function SquadCards({ locale, players, catalog }: { locale: Locale; players: Player[]; catalog?: string }) {
  if (!players.length) return <p className="playersEmpty">{clubText(locale, "empty")}</p>
  return <div className="playersGrid">{players.map(player =>
    <PlayerCard key={player.id} {...player} locale={locale} catalogContext={catalog}
      club={player.club?.name ?? null} clubSlug={player.club?.slug}
      clubImageUrl={player.club?.imageUrl} clubAsset={player.club?.asset} />
  )}</div>
}

export function SquadList({ locale, players, catalog }: { locale: Locale; players: Player[]; catalog?: string }) {
  if (!players.length) return <p className="playersEmpty">{clubText(locale, "empty")}</p>
  return <PlayerCollection locale={locale} players={players} catalog={catalog} />
}
