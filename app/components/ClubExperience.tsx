import Link from "next/link"
import { t, localeTags, type Locale } from "../../lib/i18n"
import { clubText, SQUAD_SORTS } from "../../lib/i18n/clubExperience"
import { displayPosition } from "../../lib/i18n/presentation"
import { profilePositionFamily } from "../../lib/profileRating"
import { entityHref } from "../../lib/connectedNavigation"
import type { ClubRating } from "../../lib/clubRating"
import { fc27ClubGameData } from "../../lib/fc27ClubGameData"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import type { Player } from "../../types/player"
import PlayerImage from "./PlayerImage"
import PlayerCard from "./PlayerCard"
import type { ReactNode } from "react"
import { organizeClubPitch, groupClubSquad, uniqueClubRoster, validPitchOverall, type PitchPlayer } from "../../lib/clubPitchLayout"
import { OfficialLineupPanel } from "./OfficialLineupPanel"
import type { OfficialLineupView } from "../../types/officialLineup"

export function ClubRatingPanel({ locale, rating, eaTeamId }: { locale: Locale; rating: ClubRating; eaTeamId?: string | null }) {
  const number = (value: number | null) => value === null ? "—" : value.toLocaleString(localeTags[locale], { maximumFractionDigits: 1, minimumFractionDigits: 1 })
  const game = fc27ClubGameData(eaTeamId)
  const stars = game.stars?.toFixed(1) ?? "—"
  return <section className="clubRatingPanel" aria-label={clubText(locale, "rating")}>
    <div><span>{clubText(locale, "rating")}</span><strong>{number(rating.overall)}</strong></div>
    {eaTeamId && <div><span>{locale === "pt" ? "Estrelas FC27" : "FC27 stars"}</span><strong className="clubGameStars" aria-label={game.stars === null ? (locale === "pt" ? "Estrelas indisponíveis" : "Stars unavailable") : `${stars} ${locale === "pt" ? "de 5 estrelas" : "out of 5 stars"}`}>
      {game.stars === null ? "—" : <>{Array.from({ length: Math.floor(game.stars) }, (_, i) => <span key={i} aria-hidden="true">★</span>)}{game.stars % 1 ? <span key="half" className="clubGameHalfStar" aria-hidden="true">★</span> : null}<span className="clubGameStarValue" aria-hidden="true">{stars}/5</span></>}
    </strong></div>}
    {eaTeamId && <div><span>{locale === "pt" ? "Orçamento inicial de transferências" : "Starting transfer budget"}</span><strong>{game.budgetEur === null ? "—" : formatCompactCurrency(game.budgetEur, locale)}</strong></div>}
    {eaTeamId && <details className="clubGameInfo"><summary aria-label={locale === "pt" ? "Informações sobre estrelas e orçamento" : "About stars and transfer budget"}><span aria-hidden="true">ⓘ</span></summary><p>{locale === "pt" ? "Estrelas do FC27 base. Orçamento de referência para nova Carreira padrão; o saldo muda durante o jogo." : "FC27 base stars. Reference budget for a new default Career; your balance changes during play."}</p></details>}
  </section>
}

function PitchPortrait({ locale, player, position }: { locale: Locale; player: PitchPlayer; position: string }) {
  return <Link prefetch={false} href={entityHref(locale, "jogadores", player.slug)!} className="clubPitchPlayer" data-position={position}>
    <PlayerImage locale={locale} src={player.imageUrl ?? undefined} alt={player.name} className="pitchPortrait" fallbackClassName="pitchPortrait portraitFallback" />
    <strong>{player.name}</strong><span className="clubPitchPosition positionText" data-position-family={profilePositionFamily(position)}>{displayPosition(position, locale)}</span>
    <span className="pitchOverall"><small>EA</small> {validPitchOverall(player.officialOverall) ? player.officialOverall : "—"}</span>
  </Link>
}

export function SquadPositionPanel({ locale, players, selectedIds, official = false, catalog }: { locale: Locale; players: PitchPlayer[]; selectedIds: ReadonlySet<string>; official?: boolean; catalog?: string }) {
  const unique = uniqueClubRoster(players)
  const groups = groupClubSquad(unique)
  return <section className="clubAllPlayers" aria-label={clubText(locale, "allPlayers")} data-roster-count={unique.length}>
    <div className="sectionTitleRow"><h2>{clubText(locale, "allPlayers")}</h2><span>{unique.length}</span></div>
    <div className="squadPositionGroups">{groups.map(group => <section key={group.key} className="squadPositionGroup" aria-label={clubText(locale, group.key)}>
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
    </section>)}</div>
    {!unique.length && <p className="playersEmpty">{clubText(locale, "empty")}</p>}
  </section>
}

export function ClubPitch({ locale, players, information, squadHref, officialLineup, catalog }: { locale: Locale; players: PitchPlayer[]; information?: ReactNode; squadHref?: string; officialLineup?: OfficialLineupView | null; catalog?: string }) {
  const xi = officialLineup ? null : organizeClubPitch(players)
  const selectedIds = new Set(officialLineup
    ? officialLineup.startXI.flatMap(row => row.catalog ? [row.catalog.id] : [])
    : xi!.selected.map(slot => slot.player.id))
  return <section className="clubOverview">
    {officialLineup ? <OfficialLineupPanel locale={locale} lineup={officialLineup} /> : xi && (<div className="clubFieldPanel">
      <div className="fieldHeading"><span className="sectionEyebrow">{clubText(locale, "previewLabel")}</span><h2>{clubText(locale, "organization")} {xi.formation && <span className="xiFormation">{xi.formation}</span>}</h2></div>
      {xi.formation ? <div className="clubPitch clubXiPitch" aria-label={clubText(locale, "organization")}>
        <div className="pitchMarkings" aria-hidden="true"><i className="pitchHalf" /><i className="pitchCircle" /><i className="pitchBox pitchBoxTop" /><i className="pitchBox pitchBoxBottom" /></div>
        {xi.rows.map((row, index) => <div key={index} className={`clubPitchRow ${row.length === 5 ? "xiRowWide" : ""}`}>
          <div className="clubPitchPlayers">{row.map(slot => <PitchPortrait key={slot.player.id} locale={locale} player={slot.player} position={slot.position} />)}</div>
        </div>)}
      </div> : <div className="xiUnavailable"><h3>{clubText(locale, "xiUnavailable")}</h3><p>{clubText(locale, "xiPartial").replace("{count}", String(xi.coverage))}</p></div>}
    </div>)}
    <SquadPositionPanel locale={locale} players={players} selectedIds={selectedIds} official={!!officialLineup} catalog={catalog} />
    {squadHref && <Link className="fullSquadLink" href={squadHref}>{clubText(locale, "allSquad")} <span aria-hidden="true">↗</span></Link>}
    {information}
  </section>
}

export function SquadSort({ locale, sort, tab, search, query }: { locale: Locale; sort: string; tab?: string; search?: string; query?: URLSearchParams }) {
  return <form method="get" className="directoryFilters">
    {query && [...query].map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    {tab && <input type="hidden" name="tab" value={tab} />}
    <label>{t(locale, "Buscar por nome")}<input type="search" name="search" defaultValue={search} maxLength={200} /></label>
    <label>{clubText(locale, "sort")}<select name="sort" defaultValue={sort}>
      {SQUAD_SORTS.map(value => <option key={value} value={value}>{clubText(locale, value)}</option>)}
    </select></label><button type="submit" className="uiButton uiButtonPrimary">{t(locale, "Buscar")}</button>
  </form>
}

export function SquadList({ locale, players, catalog }: { locale: Locale; players: Player[]; catalog?: string }) {
  if (!players.length) return <p className="playersEmpty">{clubText(locale, "empty")}</p>
  return <div className="playersGrid">{players.map(player =>
    <PlayerCard key={player.id} {...player} locale={locale} catalogContext={catalog}
      club={player.club?.name ?? null} clubSlug={player.club?.slug}
      clubImageUrl={player.club?.imageUrl} clubAsset={player.club?.asset} />
  )}</div>
}
