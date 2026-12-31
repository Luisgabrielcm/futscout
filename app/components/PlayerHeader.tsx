import PlayerNationalityFlags from './PlayerNationalityFlags'
import { t, type Locale } from "../../lib/i18n"
import { displayPosition } from "../../lib/i18n/presentation"

import type {
  Player,
} from "../../types/player"

import {
  formatCompactCurrency,
} from "../../utils/formatCurrency"

import PlayerImage from "./PlayerImage"
import { profilePositionFamily } from "../../lib/profileRating"
import { getBestProfileSecondary } from "../../lib/playerProfilePositions"
import Link from "next/link"
import { relatedPlayersHref } from "../../lib/connectedNavigation"
import { clubText } from "../../lib/i18n/clubExperience"
import { wagePresentation, type PublishedWage } from "../../lib/wagePublication"
import { careerEconomicCells, squadGameContractCell, type CareerEconomicView } from '../../lib/fc27Economics'
import { gamePreliminaryMarketAmount } from '../../lib/preliminaryMarket'
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import CareerEconomicValue from './CareerEconomicValue'
import EconomicSummary from "./EconomicSummary"
import { confirmedEconomicFreeAgent, freeAgentContractLabel, publicClause, publicContractUntil, zeroGameFreeAgentEconomics, zeroGameSalary, type PublicEconomicOverlay } from "../../lib/publicEconomicOverlay"

type PlayerHeaderProps = {
  confirmedAdditionalNationalities?: readonly string[]
  additionalNationalitySources?: Readonly<Record<string, string>>
  locale?: Locale
  player: Player
  valueContext?: "market" | "career-mode"
  wage?: PublishedWage
  fixedSalary?: { title: string; value: string; detail: string; sourceUrl: string }
  economicOverlay?: PublicEconomicOverlay
  careerEconomics?: { active: boolean; view?: CareerEconomicView }
}

export default function PlayerHeader({ locale = "pt",
  confirmedAdditionalNationalities,
  additionalNationalitySources,
  player,
  wage,
  fixedSalary,
  economicOverlay,
  careerEconomics,
}: PlayerHeaderProps) {
  const gameEconomicsExcluded = zeroGameFreeAgentEconomics(player, "GAME")
  const freeAgent = confirmedEconomicFreeAgent(player, 'GAME')
  const zeroGameEconomics = freeAgent || !careerEconomics?.active && gameEconomicsExcluded
  const selectedGame = !freeAgent && careerEconomics?.active && !careerEconomics.view?.squadContractYear ? careerEconomics.view : undefined
  const unknownGameFields = !!careerEconomics?.active && !selectedGame && gameEconomicsExcluded
  const zeroSalary = freeAgent || !careerEconomics?.active && zeroGameSalary(player, "GAME")
  const publishedWage = zeroSalary ? null : wagePresentation(wage, player.id, locale)
  const gameCells = careerEconomicCells(careerEconomics?.view, locale, 'GAME')
  const squadContract = careerEconomics?.active && !economicOverlay?.contract && !gameEconomicsExcluded
    ? squadGameContractCell(careerEconomics.view, locale) : null
  const native = player.transferContext === 'REAL' ? null : player.nativeGameProfile
  const careerMoney = !gameEconomicsExcluded ? native?.careerMoney : undefined
  const scouting = !zeroGameEconomics && !gameEconomicsExcluded ? native?.careerScouting : undefined
  const managerMarket = player.gameCareerManagerMarket
  const managerMarketAmount = gamePreliminaryMarketAmount(managerMarket,
    player.transferContext ?? 'GAME', player.marketValueReadState, player.marketValue,
    !!(careerMoney?.MARKET_VALUE || scouting?.displayedXvt), zeroGameEconomics || gameEconomicsExcluded)
  const externalMarket = gamePreliminaryMarketAmount(managerMarketAmount === null ? player.gameOpenFootballMarket : undefined,
    player.transferContext ?? 'GAME', player.marketValueReadState, player.marketValue,
    !!(careerMoney?.MARKET_VALUE || scouting?.displayedXvt), zeroGameEconomics || gameEconomicsExcluded)
  const preliminaryMarket = gamePreliminaryMarketAmount(externalMarket === null && managerMarketAmount === null ? player.gamePreliminaryMarket : undefined,
    player.transferContext ?? 'GAME', player.marketValueReadState, player.marketValue,
    !!(careerMoney?.MARKET_VALUE || scouting?.displayedXvt), zeroGameEconomics || gameEconomicsExcluded)
  const marketAmount = player.marketValue ?? managerMarketAmount ?? externalMarket ?? preliminaryMarket
  const nativeMarket = careerMoney?.MARKET_VALUE
  const marketValue = freeAgent ? formatCompactCurrency(0, locale) : marketAmount !== null ? formatCompactCurrency(marketAmount, locale) :
    scouting ? formatCompactCurrency(scouting.displayedXvt, locale, scouting.currency) :
    nativeMarket && !nativeMarket.releaseClauseAbsent ? formatCompactCurrency(nativeMarket.amount, locale, nativeMarket.currency) : '—'
  const secondary = getBestProfileSecondary(player)
  const positions = secondary ? [player.position, secondary] : [player.position]
  const alternateWage = publishedWage ?? fixedSalary
  return (
    <section
      className="playerHeader gameProfileHeader"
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
            loading="eager"
          />
        </div>

        <div
          className="playerHeaderInfo"
        >
          <h1>{player.name}</h1>
          {player.transferContext !== 'REAL' && <PlayerNationalityFlags locale={locale} primary={player.nationality}
            confirmedAdditional={confirmedAdditionalNationalities} additionalSources={additionalNationalitySources} context="GAME" />}
          <div className="playerHeaderPositions" aria-label={t(locale, "Posições do jogador")}>
            {positions.map((position, index) => <Link key={position} href={relatedPlayersHref(locale, { position })}
              data-position-family={profilePositionFamily(position)}
              className={`playerHeaderPosition ${index === 0 ? "playerPositionPrimary" : "playerPositionSecondary"}`}
              title={index === 0 ? t(locale, "Posição principal") : t(locale, "Posição secundária")}>
              {displayPosition(position, locale)}
            </Link>)}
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

        </div>

        {/* ==================================
            MERCADO
        ================================== */}

      </div>
        <EconomicSummary locale={locale} context="GAME" freeAgent={zeroGameEconomics} zeroSalary={!selectedGame && zeroSalary}
          estimatedMarket={!freeAgent && (marketAmount === null ? !!scouting : player.marketValue === null || player.economicMarketValue?.provider === "FUTSCOUT_VALUE")}
          estimatedSalary={!selectedGame && !zeroSalary && wage?.kind === "ESTIMATE"} fields={{
          marketValue,
          weeklySalary: selectedGame ? <CareerEconomicValue locale={locale} weekly cell={gameCells.salary} /> : zeroSalary
            ? formatCompactCurrency(0, locale) : alternateWage
              ? formatCompactCurrency(withoutWeeklyUnit(alternateWage.value) ?? alternateWage.value, locale) : "—",
          contractUntil: selectedGame ? <CareerEconomicValue locale={locale} cell={gameCells.contract} /> : zeroGameEconomics
            ? freeAgentContractLabel(locale) : unknownGameFields ? "—" : squadContract
              ? <CareerEconomicValue locale={locale} cell={squadContract} /> : publicContractUntil(economicOverlay, locale),
          releaseClause: selectedGame ? <CareerEconomicValue locale={locale} cell={gameCells.clause} /> : zeroGameEconomics
            ? formatCompactCurrency(0, locale) : unknownGameFields ? "—" : formatCompactCurrency(publicClause(economicOverlay, locale), locale),
        }} />
    </section>
  )
}
