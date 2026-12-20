import { formatCompactCurrency } from "../../utils/formatCurrency"
import type { Locale } from "../../lib/i18n/config"
import type { GenericEconomicView } from "../../lib/genericEconomicTypes"
import styles from "./GenericEconomicPanel.module.css"

export default function GenericEconomicPanel({ view, locale }: { view: GenericEconomicView; locale: Locale }) {
  const pt = locale === "pt"
  const money = (value: number) => formatCompactCurrency(value, locale)
  return <section className={styles.panel} data-domain="simulation" data-ea-id={view.eaId}
    data-status="ESTIMATED" data-confidence="LOW" aria-labelledby="game-economic-simulation-title">
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>FutScout · {pt ? "Modo carreira" : "Career Mode"}</p>
        <h2 id="game-economic-simulation-title">{pt ? "Estimativas para simulação" : "Simulation estimates"}</h2></div>
      <span className={styles.badge}>ESTIMATED · {pt ? "confiança LOW" : "LOW confidence"}</span>
    </header>
    <dl className={styles.figures}>
      <div><dt>{pt ? "Salário semanal estimado" : "Estimated weekly wage"}</dt>
        <dd data-field="simulation-weekly-wage">{money(view.weeklyWageEur)}<small> / {pt ? "semana" : "week"}</small></dd>
      </div>
      <div><dt>{pt ? "Valor estimado para simulação" : "Estimated simulation value"}</dt>
        <dd data-field="simulation-market-value">{money(view.marketValueEur)}</dd>
      </div>
    </dl>
    <div className={styles.reference} data-domain="game-source-reference">
      <strong>{pt ? "Contrato no arquivo local" : "Contract in the local file"}: {view.contractReference.endYear} ({pt ? "ano" : "year"})</strong>
      <p>{pt ? "Cláusula existente no jogo: desconhecida (UNKNOWN)." : "Existing in-game release clause: unknown (UNKNOWN)."}</p>
    </div>
    <details className={styles.details} data-domain="simulation-hypotheses">
      <summary>{pt ? "Hipóteses de simulação" : "Simulation assumptions"}</summary>
      <dl className={styles.hypotheses}>
        <div><dt>{pt ? "Duração hipotética" : "Hypothetical duration"}</dt><dd>{view.simulation.durationYears} {pt ? view.simulation.durationYears === 1 ? "ano" : "anos" : view.simulation.durationYears === 1 ? "year" : "years"}</dd></div>
        <div><dt>{pt ? "Cláusula hipotética" : "Hypothetical release clause"}</dt><dd data-field="hypothetical-clause">{money(view.simulation.releaseClauseEur)}</dd>
        </div>
      </dl>
    </details>
  </section>
}
