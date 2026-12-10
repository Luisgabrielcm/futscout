import { t, type Locale } from "../../lib/i18n"
import { getPlayerProfilePositions } from "../../lib/playerProfilePositions"
import { displayPosition } from "../../lib/i18n/presentation"

import type { Player, PlayerPosition } from "../../types/player"

import {
    calculatePositionOverall,
    type CalculatedPosition,
} from "../../utils/calculatePositionOverall"

type PlayerPositionsProps = {
  locale?: Locale
  player: Player
}

export default function PlayerPositions({ locale = "pt",
  player,
}: PlayerPositionsProps) {
  /* ========================================
     POSIÇÕES DISPONÍVEIS
  ======================================== */

  const officialPositions = getPlayerProfilePositions(player)
  const positionNames: CalculatedPosition[] = [
    "ATA",
    "PE",
    "MEI",
    "PD",
    "MC",
    "VOL",
    "LE",
    "ZAG",
    "LD",
  ]

  /* ========================================
     CALCULA NOTA DE CADA POSIÇÃO
  ======================================== */

  const positions = positionNames.map(
    (position) => ({
      key: position,
      label: displayPosition(position, locale),

      score: calculatePositionOverall(
        player,
        position
      ),
    })
  )

  /* ========================================
     POSIÇÃO PRINCIPAL
  ======================================== */

  const primaryPositionData =
    positions.find(
      (item) =>
        item.key === player.position
    )

  /* ========================================
     POSIÇÕES RELACIONADAS
  ======================================== */

  const relatedPositions: Partial<
    Record<
      CalculatedPosition,
      CalculatedPosition[]
    >
  > = {
    MC: ["MEI", "VOL"],

    MEI: [
      "MC",
      "PE",
      "PD",
    ],

    VOL: [
      "MC",
      "ZAG",
    ],

    PE: [
      "PD",
      "ATA",
    ],

    PD: [
      "PE",
      "ATA",
    ],

    ATA: [
      "PE",
      "PD",
    ],

    LE: [
      "LD",
      "VOL",
    ],

    LD: [
      "LE",
      "VOL",
    ],

    ZAG: [
      "VOL",
    ],
  }

  /* ========================================
     AJUSTE DE PROXIMIDADE POSICIONAL
  ======================================== */

  const adjustedPositions =
    positions.map((position) => {
      if (!primaryPositionData) {
        return position
      }

      /* NÃO ALTERA A POSIÇÃO PRINCIPAL */

      if (
        position.key === player.position
      ) {
        return position
      }

      const related =
        relatedPositions[
          player.position as CalculatedPosition
        ] ?? []

      const isRelated =
        related.includes(
          position.key
        )

      /*
        Regra FutScout:

        Se uma posição relacionada tiver
        uma nota maior que a posição principal,
        sua vantagem máxima será de +1.

        Exemplo:

        MC principal = 88
        MEI calculado = 90

        Resultado:
        MC = 88
        MEI = 89
      */

      if (
        isRelated &&
        position.score >= 80 &&
        position.score >
          primaryPositionData.score + 1
      ) {
        return {
          ...position,

          score:
            primaryPositionData.score + 1,
        }
      }

      return position
    })

  /* ========================================
     ORDENA MELHORES POSIÇÕES
  ======================================== */

  const pitchSlots = [
    ["ATA", "pitchAta"], ["PE", "pitchPe"], ["SA", "pitchSa"], ["PD", "pitchPd"],
    ["MEI", "pitchMei"], ["ME", "pitchMe"], ["MC", "pitchMc"], ["MD", "pitchMd"],
    ["VOL", "pitchVol"], ["LE", "pitchLe"], ["ZAG", "pitchZag"], ["LD", "pitchLd"],
  ] as const
  const scores = new Map<PlayerPosition, number>(adjustedPositions.map(({ key, score }) => [key, score]))
  const alternatives = adjustedPositions.filter(({ key }) => !officialPositions.includes(key))
    .sort((a, b) => b.score - a.score).slice(0, Math.max(0, 6 - officialPositions.length))
  const bestPositions = [...officialPositions, ...alternatives.map(({ key }) => key)]

  function getPositionClass(score: number | undefined) {
    if (score === undefined) return ""
    if (score >= 85) return "positionHigh"
    if (score >= 75) return "positionMedium"
    return "positionLow"
  }

  function getPositionType(position: PlayerPosition) {
    if (position === player.position) return "primary"
    return officialPositions.includes(position) ? "secondary" : "alternative"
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

          {pitchSlots.map(([position, slot]) => {
            const type = getPositionType(position)
            const score = scores.get(position)
            return <div key={position} data-position={position} data-position-type={type}
              title={type === "alternative" ? undefined : t(locale, type === "primary" ? "Principal" : "Secundária")}
              className={`pitchPosition ${slot} ${getPositionClass(score)} ${type}PitchPosition`}>
              <span>{displayPosition(position, locale)}</span>
              <strong>{score ?? "—"}</strong>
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
