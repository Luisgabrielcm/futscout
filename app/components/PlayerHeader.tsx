import { t, type Locale } from "../../lib/i18n"
import EstimatedValueNote from './EstimatedValueNote'
import { displayFoot, displayPosition } from "../../lib/i18n/presentation"

import type {
  Player,
} from "../../types/player"

import {
  formatCurrency,
} from "../../utils/formatCurrency"

import {
  getOverallDifference,
} from "../../utils/getOverallDifference"

import PlayerImage from "./PlayerImage"
import CountryFlag from "./CountryFlag"
import PlayerClubContexts from "./PlayerClubContexts"
import { getPlayerProfilePositions } from "../../lib/playerProfilePositions"
import PlayerLoanContext, { LoanContextStyles } from "./PlayerLoanContext"
import Link from "next/link"
import { entityHref, nationalityHref, relatedPlayersHref } from "../../lib/connectedNavigation"
import { clubText } from "../../lib/i18n/clubExperience"
import ClubBadge from "./ClubBadge"
import LeagueLogo from "./LeagueLogo"
import { visualText } from "../../lib/i18n/visualRevision"
import { wagePresentation, type PublishedWage } from "../../lib/wagePublication"
import { careerEconomicCells, type CareerEconomicView } from '../../lib/fc27Economics'
import CareerEconomicValue from './CareerEconomicValue'
import { publicClause, publicContractUntil, zeroGameFreeAgentEconomics, zeroGameSalary, type PublicEconomicOverlay } from "../../lib/publicEconomicOverlay"

type PlayerHeaderProps = {
  locale?: Locale
  player: Player
  valueContext?: "market" | "career-mode"
  wage?: PublishedWage
  fixedSalary?: { title: string; value: string; detail: string; sourceUrl: string }
  economicOverlay?: PublicEconomicOverlay
  careerEconomics?: { active: boolean; view?: CareerEconomicView }
}

export default function PlayerHeader({ locale = "pt",
  player,
  wage,
  fixedSalary,
  economicOverlay,
  careerEconomics,
}: PlayerHeaderProps) {
  const gameEconomicsExcluded = zeroGameFreeAgentEconomics(player, "GAME")
  const zeroGameEconomics = !careerEconomics?.active && gameEconomicsExcluded
  const unknownGameFields = !!careerEconomics?.active && !careerEconomics.view && gameEconomicsExcluded
  const zeroSalary = !careerEconomics?.active && zeroGameSalary(player, "GAME")
  const publishedWage = zeroSalary ? null : wagePresentation(wage, player.id, locale)
  const gameCells = careerEconomicCells(careerEconomics?.view, locale, 'GAME')
  const selectedGame = careerEconomics?.active && careerEconomics.view
  const positions = getPlayerProfilePositions(player)
  const clubHref = entityHref(locale, "clubes", player.club?.slug)
  const leagueHref = entityHref(locale, "ligas", player.leagueSlug)
  const countryHref = nationalityHref(locale, player.nationality)
  /* ========================================
     OVR ATUAL
  ======================================== */

  const displayedDynamicOverall =
    player.dynamicOverall ??
    player.baseOverall

  const overallDifference =
    player.dynamicOverall !== null
      ? getOverallDifference(
          player.baseOverall,
          player.dynamicOverall
        )
      : null

  /* ========================================
     DADOS OPCIONAIS
  ======================================== */

  const age =
    player.age !== null
      ? t(locale, "ageYears", { age: player.age })
      : t(locale, "Idade não informada")

  const height =
    player.height !== null
      ? `${player.height} cm`
      : t(locale, "Altura não informada")

  const preferredFoot =
    player.preferredFoot
      ? t(locale, "footLabel", { foot: displayFoot(player.preferredFoot, locale) })
      : t(locale, "Pé não informado")

  const clubName =
    player.club?.name ??
    (player.gameRosterMembership==='NG_FA'?(locale==='pt'?'NG-FA (elenco EA)':'NG-FA (EA roster)'):t(locale, "Sem clube"))

  const clubIdentity = <><ClubBadge locale={locale} asset={player.club?.asset} name={clubName} className="playerHeaderClubBadge" /><span>{clubName}</span></>

  /* ========================================
     RENDER
  ======================================== */

  return (
    <section
      className="playerHeader"
    >
      {/* ====================================
          IDENTIDADE
      ==================================== */}

      <div
        className="playerHeaderIdentity"
      >
        <div
          className="playerHeaderPhoto"
        >
          <PlayerImage locale={locale}
            src={player.image}
            alt={player.name}
          />
        </div>

        <div
          className="playerHeaderInfo"
        >
          <div className="playerHeaderPositions" aria-label={t(locale, "Posições do jogador")}>
            {positions.map((position, index) => <Link key={position} href={relatedPlayersHref(locale, { position })}
              className={`playerHeaderPosition ${index === 0 ? "playerPositionPrimary" : "playerPositionSecondary"}`}
              title={index === 0 ? t(locale, "Posição principal") : t(locale, "Posição secundária")}>
              {displayPosition(position, locale)}
            </Link>)}
          </div>

          <h1>
            {player.name}
          </h1>

          {player.transferContexts?.game ? <><LoanContextStyles /><PlayerLoanContext value={player.transferContexts.game} playerName={player.name} locale={locale} showPlayerName={false} />
            {player.transferContexts.projectedRealLoanRoute && <p>{locale === "en" ? "Documented real loan; no official EA loan is inferred:" : "Empréstimo real documentado; não representa empréstimo oficial no snapshot EA:"} {player.transferContexts.projectedRealLoanRoute.parentClub.name} → {player.transferContexts.projectedRealLoanRoute.playingClub.name}</p>}
            {player.transferContexts.snapshotGame && <details className="originalEaSnapshot"><summary>{locale === "en" ? "Original EA snapshot — historical reference" : "Snapshot EA original — referência histórica"}</summary>
              <PlayerLoanContext value={player.transferContexts.snapshotGame} playerName={player.name} locale={locale} showPlayerName={false} />
            </details>}
          </> : player.clubContexts ? <PlayerClubContexts contexts={player.clubContexts} locale={locale} /> : <div
            className="playerHeaderClub"
          >
            <span className="catalogContextLabel">EA FC</span>
            {clubHref ? <Link href={clubHref} className="playerClubLink">{clubIdentity}</Link> : <div className="playerClubLink">{clubIdentity}</div>}
            {player.league && (leagueHref ? <Link className="playerHeaderLeague" href={leagueHref}><LeagueLogo locale={locale} name={player.league} asset={player.leagueAsset} size="small" />{player.league}</Link> : <span className="playerHeaderLeague"><LeagueLogo locale={locale} name={player.league} asset={player.leagueAsset} size="small" />{player.league}</span>)}
          </div>

          }

          <div
            className="playerHeaderMeta"
          >
            <span className="catalogContextLabel">{visualText(locale, "nationality")}</span>
            {countryHref ? <Link href={countryHref}><CountryFlag locale={locale} country={player.nationality} /></Link> : <CountryFlag locale={locale} country={player.nationality} />}

            <span>
              •
            </span>

            <span>
              {age}
            </span>

            <span>
              •
            </span>

            <span>
              {height}
            </span>

            <span>
              •
            </span>

            <span>
              {
                preferredFoot
              }
            </span>
          </div>
        </div>
      </div>

      {/* ====================================
          RESUMO NUMÉRICO
      ==================================== */}

      <div
        className="playerHeaderStats"
      >
        {/* ==================================
            OVR
        ================================== */}

        <div
          className="playerHeaderStat"
        >
          <span>
            OVR EA
          </span>

          <Link href={relatedPlayersHref(locale, { minOverall: player.baseOverall })} title={clubText(locale, "minimumOverall")} aria-label={`${clubText(locale, "minimumOverall")}: ${player.baseOverall}`}><strong
            className="playerHeaderStatMain"
          >
            {
              player.baseOverall
            }
          </strong></Link>
          <small>{clubText(locale, "exploreOverall")} {player.baseOverall}</small>

          {player.dynamicOverall !== null && <small>OVR FutScout: {displayedDynamicOverall}</small>}
          {overallDifference !== null && overallDifference !== 0 && (
            <small
              className={
                overallDifference >
                0
                  ? "positive"
                  : overallDifference <
                      0
                    ? "negative"
                    : "stable"
              }
            >
              {overallDifference >
              0
                ? "+"
                : ""}

              {
                overallDifference
              }
            </small>
          )}
        </div>

        {/* ==================================
            POTENCIAL
        ================================== */}

        <div
          className="playerHeaderStat"
        >
          <span>
            {t(locale, "POTENCIAL")}</span>

          <strong>
            {player.potential !==
            null
              ? <Link href={relatedPlayersHref(locale, { minPotential: player.potential })} title={clubText(locale, "minimumPotential")}>{player.potential}</Link>
              : "—"}
          </strong>

          <small>
            {player.potential !==
            null
              ? player.futscoutPotential?.status==='EXPERIMENTAL'?(locale==='pt'?'Estimativa FutScout · E-v1':'FutScout estimate · E-v1'):t(locale, "Potencial máximo")
              : t(locale, "Não informado")}
          </small>
        </div>

        {/* ==================================
            MERCADO
        ================================== */}

        <dl className="careerFields" data-game-economics={zeroGameEconomics ? "free-agent-zeroed" : undefined} aria-label={visualText(locale, "economicData")} style={{ gridColumn: "1 / -1" }}>
          <div>
            <dt>{visualText(locale, "marketValue")}</dt>
            <dd className="playerHeaderMarketValue">{player.marketValue !== null
              ? formatCurrency(player.marketValue, locale)
              : "—"}<EstimatedValueNote required={player.economicMarketValue?.noticeRequired} source={player.economicMarketValue} provider={player.economicMarketValue?.provider} value={player.marketValue} locale={locale} /></dd>
          </div>
            <div><dt>{selectedGame ? visualText(locale, 'weeklySalary') : publishedWage?.title ?? visualText(locale, "weeklySalary")}</dt><dd data-game-salary={!selectedGame && zeroSalary ? "zeroed" : undefined}>{selectedGame ? <CareerEconomicValue cell={gameCells.salary} /> : zeroSalary ? formatCurrency(0, locale) : publishedWage?.value ?? "—"}
              {!selectedGame && zeroSalary && <small className="mutedText" style={{ display: "block" }}>{locale === "pt" ? "Sem remuneração no jogo" : "No remuneration in game"}</small>}
              {!selectedGame && publishedWage && <><small className="mutedText" style={{ display: "block" }}>{publishedWage.label}</small><small className="mutedText" style={{ display: "block" }}>{publishedWage.detail}</small></>}
            </dd></div>
          {!selectedGame && !zeroSalary && fixedSalary && <div><dt>{fixedSalary.title}</dt><dd>{fixedSalary.value}
            <small className="mutedText" style={{ display: "block" }}>{fixedSalary.detail}</small>
            <a href={fixedSalary.sourceUrl} target="_blank" rel="noopener noreferrer">{locale === "pt" ? "Fonte" : "Source"}</a>
          </dd></div>}
          <div><dt>{visualText(locale, "contractUntil")}</dt><dd>{selectedGame ? <CareerEconomicValue cell={gameCells.contract} /> : zeroGameEconomics ? "0" : unknownGameFields ? "—" : publicContractUntil(economicOverlay, locale)}</dd></div>
          <div><dt>{visualText(locale, "releaseClause")}</dt><dd>{selectedGame ? <CareerEconomicValue cell={gameCells.clause} /> : zeroGameEconomics ? formatCurrency(0, locale) : unknownGameFields ? "—" : publicClause(economicOverlay, locale)}
            {!selectedGame && !zeroGameEconomics && !unknownGameFields && economicOverlay?.clause?.status === "YES" && economicOverlay.clause.conditions &&
              <small className="mutedText releaseClauseConditions" style={{ display: "block" }}>{economicOverlay.clause.conditions}</small>}
          </dd></div>
        </dl>
      </div>
    </section>
  )
}
