import { formatCompactCurrency } from "../../utils/formatCurrency"
import { RealEconomicSummary, type RenderEconomicHeader } from "./PlayerRealMarketValue"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import { readRealEconomicGapReference, readReviewedRealClub } from '../../services/realEconomicGapReferences.server'
import { reviewedRealClauseCell, reviewedRealMarketCell, reviewedRealSalaryCell } from '../../lib/realEconomicGaps'
import { connection } from "next/server"
import { canReadRealEconomics } from "../../lib/realEconomicReadGate"
import { visualText } from "../../lib/i18n/visualRevision"
import { publicClause, publicContractUntil, publicEconomicOverlay } from "../../lib/publicEconomicOverlay"
import { researchFixedSalary, researchWage } from "../../lib/researchEconomic"
import { wagePresentation } from "../../lib/wagePublication"
import { manualWage, readManualEconomics } from "../../services/adminEconomic.server"
import { readResearchEconomics } from "../../services/researchEconomicRead.server"
import { readFC27Economics } from '../../services/fc27EconomicRead.server'
import { FC27_POLICY, fc27PublicationReady } from '../../lib/fc27Economics'
import { realPublicEconomics } from '../../lib/realPublicEconomics'
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import CareerEconomicValue from './CareerEconomicValue'
import { canUseGameEconomics, realGameEconomicFallback } from '../../lib/realEconomicGameFallback'
import { selectedEaPlayer } from '../../lib/selectedEaCatalog.server'

export default async function PlayerPublishedEconomics({ playerId, eaId, dateOfBirth, locale, retiredConfirmed = false, freeAgentConfirmed = false, presentation = "section", realMarketValue, confirmedRealClub, renderHeader }: {
  playerId: string; eaId?: string | null; dateOfBirth?: string | null; locale: "pt" | "en"; retiredConfirmed?: boolean; freeAgentConfirmed?: boolean; presentation?: "section" | "header"; realMarketValue?: PlayerRealLifeProfile["realMarketValue"]; confirmedRealClub?: string | null; renderHeader?: RenderEconomicHeader
}) {
  if (freeAgentConfirmed && presentation === "header") return <RealEconomicSummary locale={locale} value={realMarketValue} renderHeader={renderHeader} freeAgent />
  const existingAllowed = canReadRealEconomics(eaId, globalThis.process?.env ?? {})
  const selected = dateOfBirth && !retiredConfirmed && !freeAgentConfirmed
    ? selectedEaPlayer({ id: playerId, externalId: eaId, dateOfBirth: new Date(dateOfBirth + 'T00:00:00Z') }) : null
  const eligible = canUseGameEconomics(selected)
  const game = await readFC27Economics(playerId, 'REAL')
  const retired = retiredConfirmed && fc27PublicationReady(FC27_POLICY)
  const references = readRealEconomicGapReference(playerId, eaId, locale, dateOfBirth)
  const missingMarket = !realMarketValue || realMarketValue.marketValueReadState === 'MISSING_CURRENT'
  const reviewed = !retiredConfirmed && !freeAgentConfirmed ? readReviewedRealClub({id:playerId,eaId,dateOfBirth}) : null
  const externalMarket = missingMarket ? reviewedRealMarketCell(reviewed, confirmedRealClub, locale) : null
  const confirmedClause = reviewedRealClauseCell(reviewed, confirmedRealClub, locale)
  const confirmedSalary = reviewedRealSalaryCell(reviewed, confirmedRealClub, locale)
  const hasReferences = !!confirmedClause || !!confirmedSalary || Object.values(references).some(Boolean)
  if (!existingAllowed && !game && !retired && !hasReferences && !eligible) return presentation === "header" ? <RealEconomicSummary locale={locale} value={realMarketValue}
    marketReference={externalMarket && formatCompactCurrency(externalMarket.value, locale)} renderHeader={renderHeader} /> : null
  await connection()
  const preserveExisting = existingAllowed || !!game || retired
  const [manualRows, researchRows] = await Promise.all([
    (preserveExisting || hasReferences || eligible) ? readManualEconomics([playerId], !!game || hasReferences || eligible) : new Map(),
    (preserveExisting || hasReferences || eligible) ? readResearchEconomics([playerId], undefined, !!game || eligible) : new Map(),
  ])
  const manual = manualRows.get(playerId), research = researchRows.get(playerId)
  const economic = publicEconomicOverlay(manual, research)
  const selectedWage = manualWage(playerId, manual) ?? researchWage(playerId, research)
  const wage = wagePresentation(selectedWage, playerId, locale)
  const originalSalary = !manual?.salary && !selectedWage ? researchFixedSalary(research, locale) : undefined
  const live = realGameEconomicFallback(selected, game, locale)
  const input = { id: playerId, locale, manual, research, wage: selectedWage,
    game, selected, references, reviewed, confirmedRealClub, retired, freeAgent: freeAgentConfirmed }
  const initial = realPublicEconomics(input)
  const { cells } = initial.needsGameFallback ? realPublicEconomics({ ...input, gameFallback: await readFC27Economics(playerId, "GAME") }) : initial
  const marketReference = externalMarket ?? (missingMarket ? live.market : null)
  // Both layouts render the same selected Real cells, including frozen references.
  // Do not reselect Research wages here: FC27-principal/current/manual precedence is unchanged.
  const wageDisplay = withoutWeeklyUnit(wage?.value ?? originalSalary?.value)
  const header = presentation === "header"
  const salaryValue = originalSalary && !wage ? formatCompactCurrency(withoutWeeklyUnit(originalSalary.value) ?? originalSalary.value, locale) : cells.salary ? <CareerEconomicValue locale={locale} weekly cell={cells.salary} /> : wageDisplay ? formatCompactCurrency(wageDisplay, locale) : "—"
  const contractValue = economic.contract ? publicContractUntil(economic, locale) : <CareerEconomicValue locale={locale} cell={cells.contract} />
  const clauseValue = economic.clause && economic.clause.status !== 'UNKNOWN' ? formatCompactCurrency(publicClause(economic, locale), locale) : <CareerEconomicValue locale={locale} cell={cells.clause} />
  if (header) {
    const salaryEstimated = !retired && !game?.salary && !manual?.salary && (!!originalSalary || selectedWage?.kind === "ESTIMATE" || !!selectedWage && research?.salary?.classification === "ESTIMATED")
    return <RealEconomicSummary locale={locale} value={realMarketValue}
      marketReference={marketReference && formatCompactCurrency(marketReference.value, locale)}
      salary={salaryValue} contract={contractValue} clause={clauseValue} estimatedSalary={salaryEstimated} renderHeader={renderHeader} />
  }
  return <section className="profileSection" data-real-economics="published">
    <h2>{locale === "pt" ? "Salário e contrato" : "Salary and contract"}</h2>
    <dl className="careerFields">
      <div><dt>{originalSalary && !wage ? originalSalary.title : cells.salary ? visualText(locale, 'weeklySalary') : (wage ? visualText(locale, "weeklySalary") : originalSalary?.title) ?? visualText(locale, "weeklySalary")}</dt><dd>{salaryValue}</dd></div>
      <div><dt>{visualText(locale, "contractUntil")}</dt><dd>{contractValue}</dd></div>
      <div><dt>{visualText(locale, "releaseClause")}</dt><dd>{clauseValue}</dd></div>
    </dl>
  </section>
}
