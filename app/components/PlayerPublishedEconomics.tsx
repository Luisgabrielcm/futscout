import { formatCompactCurrency } from "../../utils/formatCurrency"
import { RealEconomicSummary } from "./PlayerRealMarketValue"
import type { PlayerRealLifeProfile } from "../../types/playerRealLife"
import { readRealEconomicGapReference, readReviewedRealClub } from '../../services/realEconomicGapReferences.server'
import { fillRealEconomicGaps, reviewedRealClauseCell, reviewedRealMarketCell, reviewedRealSalaryCell } from '../../lib/realEconomicGaps'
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
import { projectFC27PublicEconomics } from '../../lib/fc27PublicProjection'
import { withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import CareerEconomicValue from './CareerEconomicValue'
import MarketValueInformation from "./MarketValueInformation"
import type { EconomicCell } from "../../lib/fc27Economics"
import { canUseGameEconomics, realGameEconomicFallback, realGameEconomicReference } from '../../lib/realEconomicGameFallback'
import { selectedEaPlayer } from '../../lib/selectedEaCatalog.server'

export default async function PlayerPublishedEconomics({ playerId, eaId, dateOfBirth, locale, retiredConfirmed = false, freeAgentConfirmed = false, presentation = "section", realMarketValue, confirmedRealClub }: {
  playerId: string; eaId?: string | null; dateOfBirth?: string | null; locale: "pt" | "en"; retiredConfirmed?: boolean; freeAgentConfirmed?: boolean; presentation?: "section" | "header"; realMarketValue?: PlayerRealLifeProfile["realMarketValue"]; confirmedRealClub?: string | null
}) {
  if (freeAgentConfirmed && presentation === "header") return <RealEconomicSummary locale={locale} value={realMarketValue} freeAgent />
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
  const showMarketReference = (cell: EconomicCell, licensed = false) => <>
    {formatCompactCurrency(cell.value, locale)}<MarketValueInformation locale={locale}>
      <small className="mutedText careerEconomicSource">{cell.sourceUrl ? <a href={cell.sourceUrl}>{cell.source}</a> : cell.source}</small>
      {licensed && <small className="mutedText careerEconomicSource"><a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></small>}
    </MarketValueInformation>
  </>
  const externalDisplay = externalMarket && showMarketReference(externalMarket, true)
  const hasReferences = !!confirmedClause || !!confirmedSalary || Object.values(references).some(Boolean)
  if (!existingAllowed && !game && !retired && !hasReferences && !eligible) return presentation === "header" ? <RealEconomicSummary locale={locale} value={realMarketValue} marketReference={externalDisplay} /> : null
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
  const existingCells = projectFC27PublicEconomics("REAL", undefined, manual, research, selectedWage, playerId, locale, retired).cells
  const originalSalary = !manual?.salary && !selectedWage ? researchFixedSalary(research, locale) : undefined
  const protectedFields = {
    salary: !!manual?.salary || !!wage || !!originalSalary,
    contract: !!manual?.contract || !!economic.contract,
    clause: !!economic.clause && economic.clause.status !== 'UNKNOWN',
  }
  const confirmedContract = references.contract?.sourceUrl ? references.contract : null
  const trusted = fillRealEconomicGaps(existingCells, { salary: confirmedSalary, contract: confirmedContract, clause: confirmedClause }, protectedFields)
  const needCareer = eligible && (['salary', 'contract', 'clause'] as const)
    .some(field => !protectedFields[field] && !trusted[field])
  const live = realGameEconomicFallback(selected, needCareer ? game ?? await readFC27Economics(playerId, 'GAME') : undefined, locale)
  const historical = projectFC27PublicEconomics("REAL", game, undefined, undefined, undefined, playerId, locale).cells
  const cells = fillRealEconomicGaps(trusted, {
    salary: live.salary ?? realGameEconomicReference(historical.salary, locale) ?? references.salary,
    contract: live.contract ?? realGameEconomicReference(historical.contract, locale) ?? references.contract,
    clause: live.clause ?? realGameEconomicReference(historical.clause, locale) ?? references.clause,
  }, protectedFields)
  const marketReference = missingMarket ? live.market : null
  // Both layouts render the same selected Real cells, including frozen references.
  // Do not reselect Research wages here: FC27-principal/current/manual precedence is unchanged.
  const wageDisplay = withoutWeeklyUnit(wage?.value ?? originalSalary?.value)
  const salaryValue = cells.salary ? <CareerEconomicValue locale={locale} compact={cells.salary === trusted.salary && !cells.salary.sourceUrl} weekly compactAmount cell={cells.salary} /> : wageDisplay ? formatCompactCurrency(wageDisplay, locale) : "—"
  const contractValue = economic.contract ? publicContractUntil(economic, locale) : <CareerEconomicValue locale={locale} compact={cells.contract === trusted.contract && !cells.contract?.sourceUrl} cell={cells.contract} />
  const clauseValue = economic.clause && economic.clause.status !== 'UNKNOWN' ? formatCompactCurrency(publicClause(economic, locale), locale) : <CareerEconomicValue locale={locale} compact={cells.clause === trusted.clause && !cells.clause?.sourceUrl} compactAmount cell={cells.clause} />
  if (presentation === "header") return <RealEconomicSummary locale={locale} value={realMarketValue}
    marketReference={externalDisplay ?? (marketReference && showMarketReference(marketReference))}
    salary={salaryValue} contract={contractValue} clause={clauseValue}
    salaryEstimated={!retired && !game?.salary && !manual?.salary && (!!originalSalary || selectedWage?.kind === "ESTIMATE" || !!selectedWage && research?.salary?.classification === "ESTIMATED")} />
  return <section className="profileSection" data-real-economics="published">
    <h2>{locale === "pt" ? "Salário e contrato" : "Salary and contract"}</h2>
    <dl className="careerFields">
      <div><dt>{cells.salary ? visualText(locale, 'weeklySalary') : (wage ? visualText(locale, "weeklySalary") : originalSalary?.title) ?? visualText(locale, "weeklySalary")}</dt><dd>{salaryValue}</dd></div>
      <div><dt>{visualText(locale, "contractUntil")}</dt><dd>{contractValue}</dd></div>
      <div><dt>{visualText(locale, "releaseClause")}</dt><dd>{clauseValue}</dd></div>
    </dl>
  </section>
}
