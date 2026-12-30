import Link from "next/link"
import { playerProfileHref } from "../../lib/connectedNavigation"
import type { Locale } from "../../lib/i18n"
import { profilePositionFamily } from "../../lib/profileRating"
import { displayPosition } from "../../lib/i18n/presentation"
import { getSimilarGamePlayers } from "../../services/playerService"
import type { Player } from "../../types/player"
import PlayerImage from "./PlayerImage"
import CatalogViews from "./CatalogViews"

export default async function SimilarGamePlayers({ player, locale, catalogContext }: {
  player: Pick<Player, "id" | "position" | "baseOverall" | "secondaryPosition" | "secondaryPositions">
  locale: Locale
  catalogContext?: string
}) {
  const players = await getSimilarGamePlayers(player)
  if (players.length === 0) return null

  const title = locale === "pt" ? "Jogadores semelhantes" : "Similar players"
  return <section className="profileSection" data-domain="ea" aria-labelledby="similar-game-players">
    <h2 id="similar-game-players">{title}</h2>
    <CatalogViews locale={locale} configurableColumns={false} cardsClassName="similarPlayersCards" cards={<ul className="similarPlayersStrip" aria-labelledby="similar-game-players">
      {players.map(candidate => {
        const positions = new Set([candidate.position, ...candidate.secondaryPositions, candidate.secondaryPosition])
        return <li key={candidate.id}>
          <Link className="similarPlayer" href={playerProfileHref(locale, candidate.slug, catalogContext)} prefetch={false}>
            <PlayerImage locale={locale} src={candidate.imageUrl ?? undefined} alt="" fallbackText="" fallback={<span aria-hidden="true">{candidate.name.slice(0, 1)}</span>} className="similarPlayerPhoto" fallbackClassName="similarPlayerPhoto" width={48} height={48} loading="lazy" />
            <strong className="similarPlayerName">{candidate.name}</strong>
            <span className="similarPlayerPositions">{[...positions].filter(position => position !== null).map(position => <span key={position} className="playerHeaderPosition" data-position-family={profilePositionFamily(position)}>{displayPosition(position, locale)}</span>)}</span>
            <dl>
              <div><dt>OVR EA</dt><dd>{candidate.officialOverall}</dd></div>
              <div><dt>{locale === "pt" ? "Potencial" : "Potential"}</dt><dd>{candidate.potential ?? (locale === "pt" ? "Em avaliação" : "Under evaluation")}</dd></div>
            </dl>
            <span className="similarPlayerCta">{locale === "pt" ? "Ver perfil" : "View profile"} <span aria-hidden="true">→</span></span>
          </Link>
        </li>
      })}
    </ul>} list={<table className="catalogTable"><thead><tr>
      <th scope="col">{locale === 'pt' ? 'Jogador' : 'Player'}</th><th scope="col">{locale === 'pt' ? 'Posições' : 'Positions'}</th>
      <th scope="col">OVR EA</th><th scope="col">{locale === 'pt' ? 'Potencial' : 'Potential'}</th>
    </tr></thead><tbody>{players.map(candidate => <tr key={candidate.id}>
      <th scope="row"><Link className="catalogRowIdentity" href={playerProfileHref(locale, candidate.slug, catalogContext)} prefetch={false}>
        <PlayerImage locale={locale} src={candidate.imageUrl ?? undefined} alt={candidate.name} width={36} height={36} /><span>{candidate.name}</span></Link></th>
      <td>{[...new Set([candidate.position, ...candidate.secondaryPositions, candidate.secondaryPosition])].filter(position => position !== null).map(position =>
        <span key={position} className="positionText" data-position-family={profilePositionFamily(position)}>{displayPosition(position, locale)} </span>)}</td>
      <td>{candidate.officialOverall}</td><td>{candidate.potential ?? (locale === 'pt' ? 'Em avaliação' : 'Under evaluation')}</td>
    </tr>)}</tbody></table>} />
  </section>
}
