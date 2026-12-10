import { t, type Locale } from "../../lib/i18n"
import { getBestProfileSecondary, getProfilePositionScore } from "../../lib/playerProfilePositions"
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
  const scores = new Map<PlayerPosition, number>(slots.map(({ position, score }) => [position, score]))
  const displayed: PlayerPosition[] = secondary ? [player.position, secondary] : [player.position]
  const alternatives = slots.filter(({ position }) => !displayed.includes(position))
    .sort((a, b) => b.score - a.score)
  const bestPositions = [...displayed, ...alternatives.slice(0, 6 - displayed.length).map(({ position }) => position)]

  function getPositionClass(score: number | undefined) {
    if (score === undefined) return ""
    if (score >= 85) return "positionHigh"
    if (score >= 75) return "positionMedium"
    return "positionLow"
  }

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

      <div className="playerPositionsLayout">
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
              className={`pitchPosition ${slot} ${getPositionClass(score)} ${type}PitchPosition`}>
              <span>{displayPosition(position, locale)}</span>
              <strong>{score}</strong>
            </div>
          })}
        </div>

        {/* ===================================
            POSIÇÕES E ADEQUAÇÃO
        ==================================== */}

        <div className="bestPositions">
          <div className="bestPositionsHeader">
            <span>
              {t(locale, "POSIÇÕES E ADEQUAÇÃO")}</span>

            <strong>
              {displayPosition(player.position, locale)}
            </strong>
          </div>

          <div className="bestPositionsList">
            {bestPositions.map(
              (
                position,
                index
              ) => {
                const positionType =
                  getPositionType(
                    position
                  )

                return (
                  <div
                    key={
                      position
                    }
                    className={`
                      bestPositionItem
                      ${
                        positionType ===
                        "primary"
                          ? "primaryPosition"
                          : ""
                      }
                    `}
                  >
                    {/* RANK */}

                    <span className="bestPositionRank">
                      {index + 1}
                    </span>

                    {/* POSIÇÃO */}

                    <div className="bestPositionInfo">
                      <span className="bestPositionName">
                        {
                          displayPosition(position, locale)
                        }
                      </span>

                      {/* PRINCIPAL */}

                      {positionType ===
                        "primary" && (
                        <small className="positionTypeLabel primary">
                          {t(locale, "Principal")}</small>
                      )}

                      {/* SECUNDÁRIA */}

                      {positionType ===
                        "secondary" && (
                        <small className="positionTypeLabel secondary">
                          {t(locale, "Secundária")}</small>
                      )}
                    </div>

                    {/* NOTA */}

                    <strong
                      className={getPositionClass(scores.get(position))}
                    >
                      {scores.get(position) ?? "—"}
                    </strong>
                  </div>
                )
              }
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
