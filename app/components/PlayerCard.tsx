import { t, type Locale } from "../../lib/i18n"
import { parsePlayerCatalogParams } from "../../lib/playerCatalogParams"
import { displayPosition } from "../../lib/i18n/presentation"
import CountryFlag from "./CountryFlag"
import { displaySalary, withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import { visualText } from "../../lib/i18n/visualRevision"
import type { VerifiedSalary } from "../../types/playerCareer"
import { entityHref, leagueClubsHref, playerProfileHref, relatedPlayersHref } from "../../lib/connectedNavigation"
import { wagePresentation, type PublishedWage } from "../../lib/wagePublication"
import { confirmedEconomicFreeAgent, zeroGameFreeAgentEconomics, zeroGameSalary } from "../../lib/publicEconomicOverlay"

import Link from "next/link"

import { formatCompactCurrency } from "../../utils/formatCurrency"

import PlayerImage from "./PlayerImage"
import PlayerActions from "./PlayerActions"
import ClubBadge from "./ClubBadge"
import LeagueLogo from "./LeagueLogo"
import EaAvailability from './EaAvailability'
import type { AssetReference } from "../../lib/assetPipeline"

type PlayerCardProps = {
  eaAvailability?: import('../../types/player').Player['eaAvailability']
  careerEconomicCells?: import("../../lib/fc27Economics").CareerEconomicCells
  clubShirtNumber?: number
  clubShirtRosterVersion?: string
  league?: string | null
  leagueSlug?: string | null
  comparisonHref?: string | null
  leagueAsset?: AssetReference | null
  leagueLogoUrl?: string | null
  gameMarketReference?: import("../../lib/fc27Economics").EconomicCell
  reviewedRealMarket?: import("../../lib/fc27Economics").EconomicCell
  transferContexts?: import("../../lib/jointTransferContexts").JointTransferViews
  clubContexts?: import("../../lib/clubContexts").ClubContexts
  transferContext?: "GAME" | "REAL"
  gameRosterMembership?: 'NG_FA' | 'CLUB'
  gameSalaryZero?: boolean
  locale?: Locale
  id?: string
  wage?: PublishedWage
  name: string
  slug: string
  catalogContext?: string

  age: number | null

  position: string
  secondaryPosition?: string | null
  secondaryPositions?: string[]
  nationality?: string | null
  clubImageUrl?: string | null
  clubAsset?: AssetReference | null
  salary?: VerifiedSalary | null

  club: string | null
  clubSlug?: string | null

  image?: string

  baseOverall: number

  potential:
    | number
    | null

  marketValue:
    | number
    | null

}

/* ========================================
   PLAYER CARD
======================================== */

export default function PlayerCard({ locale = "pt",
  eaAvailability,
  transferContexts, clubContexts, transferContext = "GAME", gameSalaryZero, gameRosterMembership,
  id,
  wage,
  careerEconomicCells,
  reviewedRealMarket,
  clubShirtNumber, league, leagueSlug, leagueAsset, leagueLogoUrl, comparisonHref,
  gameMarketReference,
  name,
  slug,
  catalogContext,

  age,

  position,
  secondaryPosition,
  secondaryPositions = [],
  nationality = null,
  clubImageUrl,
  clubAsset,
  salary,

  club, clubSlug,

  image,

  baseOverall,

  potential,

  marketValue,
}: PlayerCardProps) {
  const positions = [...new Set([position, ...secondaryPositions, ...(secondaryPosition ? [secondaryPosition] : [])])]
  const membership = { transferContexts, clubContexts, gameRosterMembership }
  const freeAgent = confirmedEconomicFreeAgent(membership, transferContext)
  const zeroGameEconomics = freeAgent || zeroGameFreeAgentEconomics(membership, transferContext)
  const zeroSalary = freeAgent || !careerEconomicCells?.salary && zeroGameSalary({ ...membership, gameSalaryZero }, transferContext)
  const observedSalary = zeroSalary ? null : displaySalary(salary, locale)
  const publishedWage = !zeroSalary && id ? wagePresentation(wage, id, locale) : null
  const careerSalary = freeAgent ? undefined : careerEconomicCells?.salary?.value
  const salaryValue = careerSalary ?? (zeroSalary ? formatCompactCurrency(0, locale) : publishedWage?.value ?? observedSalary ?? "—")
  const compactSalary = formatCompactCurrency(withoutWeeklyUnit(salaryValue) ?? salaryValue, locale)
  /* ======================================
     DADOS OPCIONAIS
  ====================================== */

  const playerAge =
    age !== null
      ? t(locale, "ageYears", { age })
      : t(locale, "Idade não informada")

  const playerClub =
    (freeAgent ? (locale === 'pt' ? 'Agente livre' : 'Free agent') : transferContext === "REAL" ? transferContexts?.real?.clubLabel : eaAvailability ? club : transferContexts?.game?.clubLabel) ??
    (zeroGameEconomics ? locale === "pt" ? "Agente livre" : "Free agent" : club) ??
    (gameRosterMembership==='NG_FA'?(transferContext==='REAL'?(locale==='pt'?'Clube atual não confirmado':'Current club unconfirmed'):(locale==='pt'?'NG-FA (elenco EA)':'NG-FA (EA roster)')):t(locale, "Sem clube"))
  const context = { membershipContext: transferContext, economicContext: transferContext }
  const clubPath = !zeroGameEconomics && club ? entityHref(locale, "clubes", clubSlug) : null
  const clubHref = clubPath ? `${clubPath}?${new URLSearchParams({ tab: "squad", ...context })}` : null
  const leagueHref = !zeroGameEconomics && league ? leagueClubsHref(locale, leagueSlug, transferContext) : null
  const leagueIdentity = league && <><LeagueLogo locale={locale} name={league} asset={leagueAsset} logoUrl={leagueLogoUrl} size="small" />{league}</>
  const clubIdentity = <>
    {!zeroGameEconomics && club && <ClubBadge locale={locale} asset={clubAsset} src={clubAsset ? null : clubImageUrl} name={club} size="small" className="cardClubBadge" />}
    <span>{playerClub}{!zeroGameEconomics && clubShirtNumber !== undefined && <> · #{clubShirtNumber}</>}</span>
  </>
  const marketReference = transferContext === "REAL" ? reviewedRealMarket : gameMarketReference
  const loan = transferContext === "REAL" ? transferContexts?.real : transferContexts?.game

  const playerPotential =
    potential !== null
      ? potential
      : "—"

  /* ======================================
     RENDER
  ====================================== */

  return (
    <article className="playerCard" data-profile-card>
      <PlayerActions locale={locale} slug={slug} name={name} comparisonHref={comparisonHref} />
      <div className="playerCardLink">
        {/* ==================================
            TOPO
        ================================== */}

        <div
          className="playerCardTop"
        >
          <div className="cardPositions" aria-label={t(locale, "Posições do jogador")}>
            {positions.map((value, index) => {
              const position = parsePlayerCatalogParams({ position: value }).position
              const className = `playerPosition ${index === 0 ? "playerPositionPrimary" : "playerPositionSecondary"}`
              const title = t(locale, index === 0 ? "Posição principal" : "Posição secundária")
              const label = displayPosition(value, locale)
              return position ? <Link key={value} className={className} title={title}
                href={relatedPlayersHref(locale, { position, ...context })} prefetch={false}>{label}</Link>
                : <span key={value} className={className} title={title}>{label}</span>
            })}
          </div>

        </div>

        {/* ==================================
            FOTO
        ================================== */}

        <div
          className="playerPhotoArea"
        >
          <div
            className="playerPhotoGlow"
          >
            <PlayerImage locale={locale}
              src={image}
              alt={name}
              className="playerPhoto"
              fallbackClassName="playerFallback"
            />
          </div>
        </div>

        {/* ==================================
            IDENTIDADE
        ================================== */}

        <div
          className="playerIdentity"
        >
          <h3><Link href={playerProfileHref(locale, slug, catalogContext, transferContext === "REAL" ? "real" : "ea")}
            data-growth-event="profile_open" className="playerCardProfileLink" data-profile-card-link prefetch={false}>{name}</Link></h3>

          <p className="cardClub">
            {clubHref ? <Link className="cardClubLink" href={clubHref} prefetch={false}>{clubIdentity}</Link> : clubIdentity} •{" "}
            {playerAge}
          </p>
          <div className="cardNationality"><span className="smallLabel">{visualText(locale, "nationality")}</span>
            <CountryFlag locale={locale} country={nationality} game={transferContext === "GAME"} navigation={transferContext ?? "GAME"} showConfederation /></div>
          {!zeroGameEconomics && league && (leagueHref
            ? <Link className="cardTeamLeague" href={leagueHref} prefetch={false}
              aria-label={`${locale === "pt" ? "Ver clubes de" : "View clubs in"} ${league}`}>{leagueIdentity}</Link>
            : <span className="cardTeamLeague">{leagueIdentity}</span>)}
        </div>

        {transferContext === "GAME" && <EaAvailability availability={eaAvailability} locale={locale} />}
        {transferContext === "GAME" && transferContexts?.projectedRealLoanRoute && <p className="mutedText">{locale === "en" ? "Documented real loan:" : "Empréstimo real documentado:"} {transferContexts.projectedRealLoanRoute.parentClub.name} → {transferContexts.projectedRealLoanRoute.playingClub.name}</p>}
        {loan?.loanBadge && <p className="playerLoanBadge" style={{ overflowWrap: "anywhere", maxWidth: "100%" }}>{locale === "en" ? "On loan from" : "Emprestado pelo"} {loan.parentClub!.name}</p>}
        <div className="playerCardMetrics">
          <div><span className="smallLabel">OVR EA</span><strong>{baseOverall}</strong></div>
          <div><span>{t(locale, "Potencial")}</span><strong>{playerPotential}</strong></div>
          <div className="economicField"><span className="economicLabel">{visualText(locale, "marketValue")}</span>
            <strong className="economicValue cardMoney">{freeAgent ? formatCompactCurrency(0, locale) : marketValue !== null ? formatCompactCurrency(marketValue, locale)
              : marketReference ? formatCompactCurrency(marketReference.value, locale) : "—"}</strong>
          </div>
          <p className="cardSalary economicField" data-game-salary={zeroSalary ? "zeroed" : undefined} data-game-economics={zeroGameEconomics ? "free-agent-zeroed" : undefined}><span className="economicLabel">{visualText(locale, "weeklySalary")}</span><strong className="economicValue cardMoney">{compactSalary}</strong></p>
        </div>
      </div>
    </article>
  )
}
