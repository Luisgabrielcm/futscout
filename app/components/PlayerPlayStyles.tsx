import { t, type Locale } from "../../lib/i18n"

import type {
  Player,
} from "../../types/player"
import { getPlayStyleVisual } from "../../lib/playStyleAssets"
import PlayStyleIcon from "./PlayStyleIcon"
import Link from "next/link"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { styles } from "../../lib/playStyleAssets"
import { playStylePresentation } from '../../lib/playStyleAvailability'
import { careerTraits } from '../../lib/fc27CareerTraits'
import PlayerImage from './PlayerImage'

type PlayerPlayStylesProps = {
  locale?: Locale
  player: Player
}

export default function PlayerPlayStyles({ locale = "pt",
  player,
}: PlayerPlayStylesProps) {
  const activeCareerTraits = player.transferContext === 'REAL' ? [] : careerTraits.filter(trait =>
    player.nativeGameProfile?.careerTraits?.includes(trait.key))
  const careerHeading = locale === 'pt' ? 'Traços do Modo Carreira' : 'Career Mode traits'
  return (
    <section
      className="playerPlayStyles"
    >
      <div
        className="playerPlayStylesHeader"
      >
        <span>
          EA SPORTS FC
        </span>

        <h2>
          PlayStyles
        </h2>

        <p>
          {t(locale, "Características especiais do jogador dentro do jogo.")}</p>
      </div>

      {player.playStyles.length > 0 && <p>{playStylePresentation(true,player.playStyleAvailability,locale).text}</p>}
      {player.playStyles.length > 0 ? (
        <div
          className="playerPlayStylesGrid"
        >
          {player.playStyles.map(
            (playStyle) => {
              const { playStyleKey, displayName, isPlus, iconSrc } = getPlayStyleVisual(playStyle, locale)
              const known = styles.some(style => style.key === playStyle.id)

              return (
                <div
                  key={
                    playStyle.id
                  }
                  className={`playStyleCard ${
                    isPlus
                      ? "playStylePlus"
                      : ""
                  }`}
                  data-playstyle={playStyleKey}
                >
                  {iconSrc && <div
                    className="playStyleIcon"
                    title={iconSrc ? displayName : t(locale, "Arte do PlayStyle indisponível")}
                  >
                    <PlayStyleIcon locale={locale} playStyle={playStyle} />
                  </div>}

                  <div
                    className="playStyleContent"
                  >
                    <div
                      className="playStyleTitle"
                    >
                      <strong>
                        {
                          known ? <Link href={relatedPlayersHref(locale, { playStyle: playStyle.id, ...(playStyle.level === "plus" ? { playStyleLevel: "plus" as const } : {}) })}>{displayName}</Link> : displayName
                        }
                      </strong>

                      {isPlus && (
                        <span>
                          PlayStyle+
                        </span>
                      )}
                    </div>
                    {!iconSrc && <small className="playStyleArtUnavailable">{t(locale, "Arte do PlayStyle indisponível")}</small>}
                    {playStyle.sourceSnapshot&&<small className="mutedText">{locale==='pt'?'Fonte: FC27 · elenco 1199; data da fonte não comprovada':'Source: FC27 · roster 1199; source date unverified'}</small>}
                  </div>
                </div>
              )
            }
          )}
        </div>
      ) : (
        <div
          className="playStylesEmpty"
        >
          <span>
            PLAYSTYLES
          </span>

          <p>
            {playStylePresentation(false,player.playStyleAvailability,locale).text}</p>
        </div>
      )}
      {activeCareerTraits.length > 0 && <div aria-label={careerHeading}>
        <h3>{careerHeading}</h3>
        <div className="playerPlayStylesGrid">
          {activeCareerTraits.map(trait => <div key={trait.key} className="playStyleCard" data-career-trait={trait.key}>
            <div className="playStyleIcon">
              <PlayerImage locale={locale} src={'/game-career-traits/' + trait.key + '.svg'} alt="" kind="asset"
                width={32} height={32} loading="lazy" fallbackText="" />
            </div>
            <div className="playStyleContent">
              <div className="playStyleTitle"><strong>{trait[locale].label}</strong></div>
              <small>{trait[locale].description}</small>
            </div>
          </div>)}
        </div>
      </div>}
    </section>
  )
}
