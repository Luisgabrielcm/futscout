import CountryFlag from './CountryFlag'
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
import { openFootballMarketReleases, openFootballDataLicense } from '../../lib/openFootballMarket'
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import CareerEconomicValue from './CareerEconomicValue'
import { marketSourceNote } from "./IndieMarketSource"
import EconomicSummary, { EconomicDetails } from "./EconomicSummary"
import { confirmedEconomicFreeAgent, freeAgentContractLabel, publicClause, publicContractUntil, zeroGameFreeAgentEconomics, zeroGameSalary, type PublicEconomicOverlay } from "../../lib/publicEconomicOverlay"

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
  const differentRosterYear = selectedGame && !gameEconomicsExcluded && native?.rosterContractYear !== undefined &&
    selectedGame.contractYear !== null && native.rosterContractYear !== selectedGame.contractYear
    ? native.rosterContractYear : null
  const rosterWeeklyWage = selectedGame?.salary?.currency === 'EUR' && !gameEconomicsExcluded &&
    native?.rosterWeeklyWageEur !== undefined && native.rosterWeeklyWageEur !== selectedGame.salary.amount
    ? native.rosterWeeklyWageEur : null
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
  const scoutingMoney = (field: 'WAGE_WEEKLY' | 'MARKET_VALUE') => {
    if (!scouting) return null
    const wage = field === 'WAGE_WEEKLY'
    const amount = wage ? scouting.weeklyWage : scouting.displayedXvt
    const label = wage ? (locale === 'pt' ? 'Modo Carreira · salário semanal exibido' : 'Career Mode · displayed weekly wage')
      : (locale === 'pt' ? 'Modo Carreira · xVT aproximado' : 'Career Mode · approximate xVT')
    const money = formatCompactCurrency(amount, locale, scouting.currency)
    return <small className="careerEconomicSource" data-career-scouting-field={field} data-career-scouting-amount={amount} data-career-currency={scouting.currency}>
      {label} · {money}
    </small>
  }
  const nativeMoney = (field: keyof NonNullable<typeof careerMoney>, displayed: number | null | undefined) => {
    const reference = careerMoney?.[field]
    if (!reference) return null
    const currency = reference.currency ?? 'EUR'
    if (!reference.releaseClauseAbsent && currency === 'EUR' && reference.amount === displayed) return null
    if (reference.releaseClauseAbsent) return <small className="careerEconomicSource" data-career-clause-absent="true">
      {locale === 'pt' ? 'Sem cláusula de rescisão no save observado' : 'No release clause in the observed save'}
    </small>
    return <small className="careerEconomicSource" data-game-career-money={field} data-career-observed-amount={reference.amount} data-career-currency={currency}>
      {locale === 'pt' ? 'Observado em save do Modo Carreira · data não confirmada' : 'Observed in a Career Mode save · date unverified'}{' '}
      {formatCompactCurrency(reference.amount, locale, currency)}{field === 'WAGE_WEEKLY' ? (locale === 'pt' ? ' por semana' : ' per week') : ''}
    </small>
  }
  const marketAmount = player.marketValue ?? managerMarketAmount ?? externalMarket ?? preliminaryMarket
  const nativeMarket = careerMoney?.MARKET_VALUE
  const marketValue = freeAgent ? formatCompactCurrency(0, locale) : marketAmount !== null ? formatCompactCurrency(marketAmount, locale) :
    scouting ? formatCompactCurrency(scouting.displayedXvt, locale, scouting.currency) :
    nativeMarket && !nativeMarket.releaseClauseAbsent ? formatCompactCurrency(nativeMarket.amount, locale, nativeMarket.currency) : '—'
  const secondary = getBestProfileSecondary(player)
  const positions = secondary ? [player.position, secondary] : [player.position]
  const alternateWage = publishedWage ?? fixedSalary
  return (<>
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
          />
        </div>

        <div
          className="playerHeaderInfo"
        >
          <h1>{player.name}</h1>
          {player.transferContext !== 'REAL' && player.nationality && <CountryFlag locale={locale} country={player.nationality} game />}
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
        <EconomicSummary locale={locale} context="GAME" freeAgent={zeroGameEconomics} zeroSalary={!selectedGame && zeroSalary} fields={{
          marketValue,
          weeklySalary: selectedGame ? <CareerEconomicValue locale={locale} compact weekly cell={gameCells.salary} /> : zeroSalary
            ? formatCompactCurrency(0, locale) : alternateWage
              ? formatCompactCurrency(withoutWeeklyUnit(alternateWage.value) ?? alternateWage.value, locale) : "—",
          contractUntil: selectedGame ? <CareerEconomicValue locale={locale} compact cell={gameCells.contract} /> : zeroGameEconomics
            ? freeAgentContractLabel(locale) : unknownGameFields ? "—" : squadContract
              ? <CareerEconomicValue locale={locale} compact cell={squadContract} /> : publicContractUntil(economicOverlay, locale),
          releaseClause: selectedGame ? <CareerEconomicValue locale={locale} compact cell={gameCells.clause} /> : zeroGameEconomics
            ? formatCompactCurrency(0, locale) : unknownGameFields ? "—" : formatCompactCurrency(publicClause(economicOverlay, locale), locale),
        }} />
    </section>
    <EconomicDetails locale={locale}>
              {nativeMoney('MARKET_VALUE', undefined)}
              {managerMarket && managerMarketAmount !== null && <small className="careerEconomicSource" data-career-manager-market-eur={managerMarketAmount}>
                {locale === 'pt' ? 'Estimativa externa' : 'External estimate'} · <a href={managerMarket.sourceUrl}>FC Career Manager</a> · {managerMarket.squadDate} · build {managerMarket.sourceBuild}
              </small>}
              {externalMarket !== null && <small className="careerEconomicSource" data-openfootball-market-eur={externalMarket}>
                {locale === 'pt' ? 'Estimativa externa' : 'External estimate'} · <a href={openFootballMarketReleases + player.gameOpenFootballMarket?.datasetVersion}>OpenFootballBase / Wikipedia</a> · {locale === 'pt' ? 'Base de' : 'Dataset from'} {player.gameOpenFootballMarket?.snapshotDate} · <a href={openFootballDataLicense}>CC BY-SA 4.0</a>
              </small>}
              {preliminaryMarket !== null && <small className="careerEconomicSource" data-preliminary-market-eur={preliminaryMarket}>
                {locale === 'pt' ? 'Estimativa preliminar FutScout · baixa confiança' : 'Preliminary FutScout estimate · low confidence'}
              </small>}
              {scoutingMoney('MARKET_VALUE')}
              {!freeAgent && marketSourceNote({ source: player.economicMarketValue, value: player.marketValue, locale })}
            {!selectedGame && !zeroSalary && fixedSalary && <small className="careerEconomicSource">
              {fixedSalary.title} · {formatCompactCurrency(fixedSalary.value, locale)} · {fixedSalary.detail}
            </small>}
            {!selectedGame && !zeroSalary && publishedWage && <small className="careerEconomicSource">{publishedWage.label} · {publishedWage.detail}</small>}
            {nativeMoney('WAGE_WEEKLY', selectedGame?.salary?.amount)}
            {scoutingMoney('WAGE_WEEKLY')}
            {rosterWeeklyWage !== null && <small className="careerEconomicSource">
              {locale === "pt" ? "Elenco oficial" : "Official squad"} {native?.squadWageRosterVersion ?? native?.rosterVersion} <span data-squad-weekly-wage={rosterWeeklyWage}>
                {formatCompactCurrency(rosterWeeklyWage, locale)}{locale === "pt" ? " por semana" : " per week"}
              </span>
            </small>}
            {scouting?.contractYear && scouting.careerDate && <small className="careerEconomicSource" data-career-contract-year={scouting.contractYear} data-career-date={scouting.careerDate}>
              {locale === 'pt' ? 'Ano registrado no Modo Carreira' : 'Year recorded in Career Mode'} · {scouting.contractYear}
              {' · '}{locale === 'pt' ? 'Clube do contrato não confirmado' : 'Contract club unverified'}
            </small>}
            {differentRosterYear !== null && <small className="careerEconomicSource">
              {locale === 'pt' ? 'Ano no elenco oficial' : 'Year in the official squad'} {native?.contractRosterVersion ?? native?.rosterVersion} <span data-squad-contract-year={differentRosterYear}>{differentRosterYear}</span>
            </small>}
            {squadContract && <small className="careerEconomicSource">{squadContract.source}</small>}
            {nativeMoney('RELEASE_CLAUSE', selectedGame?.clause?.amount)}
            {!selectedGame && !zeroGameEconomics && !unknownGameFields && economicOverlay?.clause?.status === "YES" && (economicOverlay.clause.conditions || economicOverlay.clause.validUntil) && <small className="careerEconomicSource">{locale === "pt" ? "Cláusula de rescisão condicional" : "Conditional release clause"}</small>}
    </EconomicDetails>
  </>)
}
