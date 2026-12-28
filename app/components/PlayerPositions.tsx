import { t, type Locale } from "../../lib/i18n"
import { getBestProfileSecondary, getProfilePositionScore } from "../../lib/playerProfilePositions"
import { profilePositionFamily, profileScoreTier } from "../../lib/profileRating"
import { displayPosition } from "../../lib/i18n/presentation"

import type { Player, PlayerPosition } from "../../types/player"

import type { CalculatedPosition } from "../../utils/calculatePositionOverall"

type PlayerPositionsProps = {
  locale?: Locale
  player: Player
}

export default function PlayerPositions({ locale = "pt",
  player,
}: PlayerPositionsProps) {
  const pitchSlots = [
    ["ATA", "pitchAta"], ["PE", "pitchPe"], ["SA", "pitchSa"], ["PD", "pitchPd"],
    ["MEI", "pitchMei"], ["ME", "pitchMe"], ["MC", "pitchMc"], ["MD", "pitchMd"],
    ["VOL", "pitchVol"], ["LE", "pitchLe"], ["ZAG", "pitchZag"], ["LD", "pitchLd"],
  ] as const satisfies readonly (readonly [CalculatedPosition, string])[]
  const secondary = getBestProfileSecondary(player)
  const slots = pitchSlots.map(([position, slot]) => ({
    position, slot, score: getProfilePositionScore(player, position),
  }))
  function getPositionType(position: PlayerPosition) {
    if (position === player.position) return "primary"
    return position === secondary ? "secondary" : "alternative"
  }

  return (
    <section className="playerPositions">
      {/* CABEÇALHO */}

      <div className="playerPositionsHeader">
        <span>{t(locale, "POSIÇÕES")}</span>

        <h2>
          {t(locale, "Mapa de posições")}</h2>
        <p>{t(locale, "Adequação estimada pelo FutScout — não são OVRs oficiais da EA.")}</p>
      </div>

      <div>
        {/* ===================================
            CAMPO
        ==================================== */}

        <div className="positionPitch">
          <div className="pitchCenterLine" />

          <div className="pitchCircle" />

          {slots.map(({ position, slot, score }) => {
            const type = getPositionType(position)
            return <div key={position} data-position={position} data-position-type={type}
              title={type === "alternative" ? undefined : t(locale, type === "primary" ? "Principal" : "Secundária")}
              className={`pitchPosition ${slot} ${profileScoreTier(score)} ${type}PitchPosition`}>
              <span className="positionText" data-position-family={profilePositionFamily(position)}>{displayPosition(position, locale)}</span>
              <strong>{score}</strong>
              {type !== "alternative" && <small className="pitchPositionMarker" aria-hidden="true">{type === "primary" ? "P" : "S"}</small>}
            </div>
          })}
        </div>

      </div>
    </section>
  )
}
