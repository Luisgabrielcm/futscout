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
import CareerEconomicValue from './CareerEconomicValue'

export default async function PlayerPublishedEconomics({ playerId, eaId, locale, retiredConfirmed = false }: {
  playerId: string; eaId?: string | null; locale: "pt" | "en"; retiredConfirmed?: boolean
}) {
  const existingAllowed = canReadRealEconomics(eaId, globalThis.process?.env ?? {})
  const game = await readFC27Economics(playerId, 'REAL')
  const retired = retiredConfirmed && fc27PublicationReady(FC27_POLICY)
  if (!existingAllowed && !game && !retired) return null
  await connection()
  const preserveExisting = existingAllowed || !!game || retired
  const [manualRows, researchRows] = await Promise.all([preserveExisting ? readManualEconomics([playerId], !!game) : new Map(), preserveExisting ? readResearchEconomics([playerId], undefined, !!game) : new Map()])
  const manual = manualRows.get(playerId), research = researchRows.get(playerId)
  const economic = publicEconomicOverlay(manual, research)
  const selectedWage = manualWage(playerId, manual) ?? researchWage(playerId, research)
  const wage = wagePresentation(selectedWage, playerId, locale)
  const cells = projectFC27PublicEconomics("REAL", game, manual, research, selectedWage, playerId, locale, retired).cells
  const originalSalary = !manual?.salary && !selectedWage ? researchFixedSalary(research, locale) : undefined
  return <section className="profileSection" data-real-economics="published">
    <h2>{locale === "pt" ? "Salário e contrato" : "Salary and contract"}</h2>
    <dl className="careerFields">
      <div><dt>{cells.salary ? visualText(locale, 'weeklySalary') : wage?.title ?? originalSalary?.title ?? visualText(locale, "weeklySalary")}</dt><dd>{cells.salary ? <CareerEconomicValue cell={cells.salary} /> : wage?.value ?? originalSalary?.value ?? "—"}
        {!cells.salary && wage && <small className="mutedText" style={{ display: "block" }}>{wage.label} · {wage.detail}</small>}
        {!cells.salary && originalSalary && <small className="mutedText" style={{ display: "block" }}>{originalSalary.detail}</small>}
        {!cells.salary && (selectedWage?.sourceUrl ?? originalSalary?.sourceUrl) && <a href={selectedWage?.sourceUrl ?? originalSalary?.sourceUrl} target="_blank" rel="noopener noreferrer">{locale === "pt" ? "Fonte" : "Source"}</a>}
      </dd></div>
      <div><dt>{visualText(locale, "contractUntil")}</dt><dd>{economic.contract ? publicContractUntil(economic, locale) : <CareerEconomicValue cell={cells.contract} />}</dd></div>
      <div><dt>{visualText(locale, "releaseClause")}</dt><dd>{economic.clause && economic.clause.status !== 'UNKNOWN' ? publicClause(economic, locale) : <CareerEconomicValue cell={cells.clause} />}
        {economic.clause?.status === "YES" && economic.clause.conditions &&
          <small className="mutedText releaseClauseConditions" style={{ display: "block" }}>{economic.clause.conditions}</small>}
      </dd></div>
    </dl>
  </section>
}
