import { readRealEconomicGapReference } from '../../services/realEconomicGapReferences.server'
import { fillRealEconomicGaps } from '../../lib/realEconomicGaps'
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

export default async function PlayerPublishedEconomics({ playerId, eaId, locale, retiredConfirmed = false }: {
  playerId: string; eaId?: string | null; locale: "pt" | "en"; retiredConfirmed?: boolean
}) {
  const existingAllowed = canReadRealEconomics(eaId, globalThis.process?.env ?? {})
  const game = await readFC27Economics(playerId, 'REAL')
  const retired = retiredConfirmed && fc27PublicationReady(FC27_POLICY)
  const references = readRealEconomicGapReference(playerId, eaId, locale)
  const hasReferences = Object.values(references).some(Boolean)
  if (!existingAllowed && !game && !retired && !hasReferences) return null
  await connection()
  const preserveExisting = existingAllowed || !!game || retired
  const [manualRows, researchRows] = await Promise.all([(preserveExisting || hasReferences) ? readManualEconomics([playerId], !!game || hasReferences) : new Map(), preserveExisting ? readResearchEconomics([playerId], undefined, !!game) : new Map()])
  const manual = manualRows.get(playerId), research = researchRows.get(playerId)
  const economic = publicEconomicOverlay(manual, research)
  const selectedWage = manualWage(playerId, manual) ?? researchWage(playerId, research)
  const wage = wagePresentation(selectedWage, playerId, locale)
  const existingCells = projectFC27PublicEconomics("REAL", game, manual, research, selectedWage, playerId, locale, retired).cells
  const originalSalary = !manual?.salary && !selectedWage ? researchFixedSalary(research, locale) : undefined
  const cells = fillRealEconomicGaps(existingCells, references, {
    salary: !!manual?.salary || !!wage || !!originalSalary,
    contract: !!manual?.contract || !!economic.contract,
    clause: !!manual?.clause || !!economic.clause && economic.clause.status !== 'UNKNOWN',
  })
  return <section className="profileSection" data-real-economics="published">
    <h2>{locale === "pt" ? "Salário e contrato" : "Salary and contract"}</h2>
    <dl className="careerFields">
      <div><dt>{cells.salary ? visualText(locale, 'weeklySalary') : (wage ? visualText(locale, "weeklySalary") : originalSalary?.title) ?? visualText(locale, "weeklySalary")}</dt><dd>{cells.salary ? <CareerEconomicValue compact weekly cell={cells.salary} /> : withoutWeeklyUnit(wage?.value) ?? originalSalary?.value ?? "—"}
      </dd></div>
      <div><dt>{visualText(locale, "contractUntil")}</dt><dd>{economic.contract ? publicContractUntil(economic, locale) : <CareerEconomicValue compact cell={cells.contract} />}</dd></div>
      <div><dt>{visualText(locale, "releaseClause")}</dt><dd>{economic.clause && economic.clause.status !== 'UNKNOWN' ? publicClause(economic, locale) : <CareerEconomicValue compact cell={cells.clause} />}
        {economic.clause?.status === "YES" && (economic.clause.conditions || economic.clause.validUntil) && (locale === "pt" ? " (condicional)" : " (conditional)")}
      </dd></div>
    </dl>
  </section>
}
