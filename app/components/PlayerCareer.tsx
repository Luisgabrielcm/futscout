import type { Locale } from "../../lib/i18n"
import { visualText } from "../../lib/i18n/visualRevision"
import { displayCareerDate, displaySalary } from "../../lib/playerCareerPresentation"
import type { PlayerCareerData } from "../../types/playerCareer"
import { historyText } from "../../lib/i18n/playerHistory"
import type { CareerEconomicCells } from '../../lib/fc27Economics'

export default function PlayerCareer({ locale, catalogClub, data, economics }: {
  locale: Locale; catalogClub: string | null; data?: PlayerCareerData | null; economics?: CareerEconomicCells
}) {
  const verified = data?.source.trim() ? data : null
  const salaryLabel = displaySalary(verified?.salary, locale)
  const principalGameSalary = economics?.salary?.method === 'FC27_EXTRACTED' ? economics.salary : null
  const fields = [
    [visualText(locale, "catalogClub"), catalogClub ?? "—"],
    [visualText(locale, "currentClub"), verified?.currentClub ?? "—"],
    [visualText(locale, "realLeague"), verified?.realLeague ?? "—"],
    [visualText(locale, "salary"), principalGameSalary?.value ?? salaryLabel ?? economics?.salary?.value ?? "—"],
    [visualText(locale, "contractUntil"), verified?.contractUntil ? displayCareerDate(verified.contractUntil, locale) : economics?.contract?.value ?? "—"],
    ...(economics ? [[visualText(locale, 'releaseClause'), economics.clause?.value ?? '—']] : []),
    [visualText(locale, "shirt"), verified?.shirtNumber ?? "—"],
    [visualText(locale, "nationalTeam"), verified?.nationalTeam?.name ?? "—"],
    [visualText(locale, "lastTransfer"), verified?.latestTransfer ?? "—"],
  ]
  return <section id="real-life" className="profileSection playerCareer" data-domain="real" aria-labelledby="real-life-title">
    <h2 id="real-life-title">{visualText(locale, "realLife")}</h2>
    <h3>{historyText(locale, "realSummary")}</h3>
    <p className="mutedText">{visualText(locale, "catalogNote")}</p>
    <dl className="careerFields">{fields.map(([label, value]) => {
      const source = label === visualText(locale, 'salary') && (principalGameSalary || !salaryLabel) ? economics?.salary?.source :
        label === visualText(locale, 'contractUntil') && !verified?.contractUntil ? economics?.contract?.source :
        label === visualText(locale, 'releaseClause') ? economics?.clause?.source : null
      return <div key={label}><dt>{label}</dt><dd>{value}{source && <small className="mutedText" style={{ display: 'block', overflowWrap: 'anywhere' }}>{source}</small>}</dd></div>
    })}</dl>
    <p className="mutedText">{principalGameSalary ? principalGameSalary.source : salaryLabel
      ? <>{visualText(locale, "observedSalary")} · {visualText(locale, "salarySource")}: {verified?.salary?.source}</>
      : visualText(locale, "salaryUnavailable")}</p>
    {!principalGameSalary && <p className="mutedText">{visualText(locale, "wageEstimateUnavailable")}</p>}
  </section>
}
