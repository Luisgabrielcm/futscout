import { formatCompactCurrency } from "../../utils/formatCurrency"
import type { Locale } from "../../lib/i18n"
import { visualText } from "../../lib/i18n/visualRevision"
import { displayCareerDate, displaySalary, withoutWeeklyUnit } from "../../lib/playerCareerPresentation"
import type { PlayerCareerData } from "../../types/playerCareer"
import { historyText } from "../../lib/i18n/playerHistory"
import type { CareerEconomicCells } from '../../lib/fc27Economics'

export default function PlayerCareer({ locale, catalogClub, data, economics, hideEconomics = false }: {
  locale: Locale; catalogClub: string | null; data?: PlayerCareerData | null; economics?: CareerEconomicCells; hideEconomics?: boolean
}) {
  const verified = data?.source.trim() ? data : null
  const salaryLabel = displaySalary(verified?.salary, locale)
  const principalGameSalary = economics?.salary?.method === 'FC27_EXTRACTED' ? economics.salary : null
  const salary = principalGameSalary?.value ?? salaryLabel ?? economics?.salary?.value
  const annualSalary = !principalGameSalary && !!salaryLabel && verified?.salary?.period === "year"
  const fields = [
    [visualText(locale, "catalogClub"), catalogClub ?? "—"],
    [visualText(locale, "currentClub"), verified?.currentClub ?? "—"],
    [visualText(locale, "realLeague"), verified?.realLeague ?? "—"],
    ...(!hideEconomics ? [[visualText(locale, annualSalary ? "salary" : "weeklySalary"), formatCompactCurrency((annualSalary ? salary : withoutWeeklyUnit(salary)) ?? "—", locale)],
    [visualText(locale, "contractUntil"), verified?.contractUntil ? displayCareerDate(verified.contractUntil, locale) : economics?.contract?.value ?? "—"],
    ...(economics ? [[visualText(locale, 'releaseClause'), formatCompactCurrency(economics.clause?.value ?? '—', locale)]] : [])] : []),
    [visualText(locale, "shirt"), verified?.shirtNumber ?? "—"],
    [visualText(locale, "nationalTeam"), verified?.nationalTeam?.name ?? "—"],
    [visualText(locale, "lastTransfer"), verified?.latestTransfer ?? "—"],
  ]
  return <section id="real-life" className="profileSection playerCareer" data-domain="real" aria-labelledby="real-life-title">
    <h2 id="real-life-title">{visualText(locale, "realLife")}</h2>
    <h3>{historyText(locale, "realSummary")}</h3>
    <p className="mutedText">{visualText(locale, "catalogNote")}</p>
    <dl className="careerFields">{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
  </section>
}
