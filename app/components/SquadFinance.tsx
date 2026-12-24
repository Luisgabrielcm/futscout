"use client"

import { useState, type FormEvent } from "react"
import { formatCompactCurrency } from "../../utils/formatCurrency"
import { SQUAD_CURRENCIES, SQUAD_PLAN_KINDS, parseSquadMoney, summarizeSquad, type SquadCurrency, type SquadMoney, type SquadPlan, type SquadMember } from "../../lib/squadPlanning"
import type { Squad, SquadCommand } from "../../lib/squadBuilder"
import type { Locale } from "../../lib/i18n"

const labels = {
  KEEP: ["Manter", "Keep"], BUY: ["Contratar", "Sign"], SELL: ["Vender", "Sell"],
  LOAN_IN: ["Receber por empréstimo", "Loan in"], LOAN_OUT: ["Emprestar", "Loan out"],
} as const
export function squadPlanLabel(kind: SquadPlan["kind"], locale: Locale) { return labels[kind][locale === "pt" ? 0 : 1] }
function formMoney(form: FormData, field: string, currency: string) {
  const value = form.get(field)
  return typeof value === "string" && value.trim() ? parseSquadMoney({ amount: Number(value), currency }) : null
}
function moneyList(totals: Partial<Record<SquadCurrency, number>>, locale: Locale, empty = "—") {
  const entries = Object.entries(totals)
  return entries.length ? entries.map(([currency, amount]) => <span key={currency}>{formatCompactCurrency(amount, locale, currency)}</span>) : empty
}
export default function SquadFinance({ squad, members, locale, execute, loading=false }: {
  squad: Squad; members: SquadMember[]; locale: Locale; execute: (command: SquadCommand) => void; loading?:boolean
}) {
  const en = locale === "en", summary = summarizeSquad(squad, members)
  const partial = en ? " · partial" : " · parcial"
  const cashPartial = summary.feesMissing > 0 || summary.otherCashCurrencies.length > 0
  const budgetExceeded = !loading && !cashPartial && summary.balance !== null && summary.balance.amount < 0
  const wagesExceeded = !loading && summary.wagesKnown >= summary.remaining && !summary.loanWagesMissing && !summary.otherWageCurrencies.length && summary.wageRoom !== null && summary.wageRoom.amount < 0
  return <section className="squadFinance" aria-label={en ? "Financial plan" : "Planejamento financeiro"}>
    {(budgetExceeded || wagesExceeded) && <p className="squadFinanceWarning" role="status">{budgetExceeded ? (en?'Transfer budget exceeded.':'Orçamento de transferências excedido.') : ''} {wagesExceeded ? (en?'Weekly wage budget exceeded.':'Limite salarial semanal excedido.') : ''}</p>}
    <details className="scoutDisclosure"><summary>{en ? "Financial planning" : "Planejamento financeiro"}</summary>
    <p className="squadCoverage">{en ? "Game values and estimates · Your planning budgets and transfer plans are a personal scenario." : "Valores e estimativas do jogo · Seus orçamentos e planos de transferências são um cenário pessoal."}</p>
    {loading ? <div className="squadFinanceLoading" role="status">{en?'Loading financial details…':'Carregando detalhes financeiros…'}</div> : <dl className="squadMetrics">
      <div><dt>{en ? "Market value" : "Valor de mercado"}{summary.marketKnown < summary.remaining ? partial : ""}</dt><dd>{moneyList(summary.market, locale)}</dd></div>
      <div><dt>{en ? "Projected weekly payroll" : "Folha semanal projetada"}{summary.wagesKnown < summary.remaining || summary.loanWagesMissing ? partial : ""}</dt><dd>{moneyList(summary.wages, locale)}</dd></div>
      <div><dt>{en ? "Spending" : "Despesas"}{summary.feesMissing ? partial : ""}</dt><dd>{moneyList(summary.spending, locale, summary.feesMissing ? "—" : formatCompactCurrency(0, locale, squad.budget?.currency))}</dd></div>
      <div><dt>{en ? "Income" : "Receitas"}{summary.feesMissing ? partial : ""}</dt><dd>{moneyList(summary.income, locale, summary.feesMissing ? "—" : formatCompactCurrency(0, locale, squad.budget?.currency))}</dd></div>
      <div><dt>{en ? "Remaining budget" : "Saldo do orçamento"}{cashPartial ? partial : ""}</dt><dd>{summary.balance ? formatCompactCurrency(summary.balance.amount, locale, summary.balance.currency) : "—"}</dd></div>
      <div><dt>{en ? "Weekly wage room" : "Margem salarial semanal"}{summary.wagesKnown < summary.remaining || summary.loanWagesMissing || summary.otherWageCurrencies.length ? partial : ""}</dt><dd>{summary.wageRoom ? formatCompactCurrency(summary.wageRoom.amount, locale, summary.wageRoom.currency) : "—"}</dd></div>
    </dl>}
    <details className="scoutDisclosure"><summary>{en ? "Set planning budgets" : "Definir orçamentos do cenário"}</summary>
      <form className="scoutInlineForm" key={squad.id} onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); const data = new FormData(event.currentTarget)
        execute({ type: "budget", budget: formMoney(data, "budget", String(data.get("currency"))), wageBudget: formMoney(data, "wages", String(data.get("wageCurrency"))) })
      }}>
        <label>{en ? "Transfer budget" : "Orçamento de transferências"}<input name="budget" type="number" min="0" max="1000000000000" step="0.01" defaultValue={squad.budget?.amount ?? ""} /></label>
        <label>{en ? "Currency" : "Moeda"}<select name="currency" defaultValue={squad.budget?.currency ?? "EUR"}>{SQUAD_CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}</select></label>
        <label>{en ? "Weekly wage budget" : "Limite salarial semanal"}<input name="wages" type="number" min="0" max="1000000000000" step="0.01" defaultValue={squad.wageBudget?.amount ?? ""} /></label>
        <label>{en ? "Wage currency" : "Moeda dos salários"}<select name="wageCurrency" defaultValue={squad.wageBudget?.currency ?? "EUR"}>{SQUAD_CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}</select></label>
        <button className="uiButton uiButtonSecondary">{en ? "Save budgets" : "Salvar orçamentos"}</button>
      </form>
    </details>
    {!loading && (summary.marketKnown < summary.remaining || summary.wagesKnown < summary.remaining || summary.feesMissing > 0 || summary.loanWagesMissing > 0) && <p className="squadCoverage">
      {en ? "Market values" : "Valores de mercado"} {summary.marketKnown}/{summary.remaining} · {en ? "Weekly wages" : "Salários semanais"} {summary.wagesKnown}/{summary.remaining}
      {summary.feesMissing > 0 && <> · {en ? "Fees to fill" : "Taxas por preencher"} {summary.feesMissing}</>}
      {summary.loanWagesMissing > 0 && <> · {en ? "Loan wage shares to fill" : "Participações salariais de empréstimo por preencher"} {summary.loanWagesMissing}</>}
    </p>}
    {!loading && (summary.otherCashCurrencies.length > 0 || summary.otherWageCurrencies.length > 0) && <p className="squadCoverage">{en ? "Cash flow by currency" : "Fluxo por moeda"} {moneyList(summary.cashflow, locale)}</p>}
    </details>
  </section>
}

export function SquadPlayerPlan({ slug, plan, locale, currency, execute }: {
  slug: string; plan?: SquadPlan; locale: Locale; currency?: SquadMoney["currency"]; execute: (command: SquadCommand) => void
}) {
  const en = locale === "en"
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<SquadPlan["kind"]>(plan?.kind ?? "KEEP")
  return <details className="scoutDisclosure squadPlayerPlan" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{plan && plan.kind !== "KEEP" ? squadPlanLabel(plan.kind, locale) : en ? "Plan" : "Planejar"}</summary>
    {open && <form className="scoutInlineForm" onSubmit={event => {
      event.preventDefault(); const data = new FormData(event.currentTarget)
      const loan = data.get("months")
      execute({ type: "plan", slug, plan: { kind, fee: formMoney(data, "fee", String(data.get("currency"))),
        wage: formMoney(data, "wage", String(data.get("wageCurrency"))), ...(typeof loan === "string" && loan ? { loanMonths: Number(loan) } : {}) } })
    }}>
      <label>{en ? "Operation" : "Operação"}<select name="kind" value={kind} onChange={event => setKind(event.target.value as SquadPlan["kind"])}>
        {SQUAD_PLAN_KINDS.map(option => <option value={option} key={option}>{squadPlanLabel(option, locale)}</option>)}
      </select></label>
      {kind !== "KEEP" && <>
        <label>{kind.startsWith("LOAN") ? en ? "Loan fee" : "Taxa de empréstimo" : en ? "Transfer fee" : "Valor da negociação"}<input name="fee" type="number" min="0" max="1000000000000" step="0.01" defaultValue={plan?.fee?.amount ?? ""} /></label>
        <label>{en ? "Currency" : "Moeda"}<select name="currency" defaultValue={plan?.fee?.currency ?? currency ?? "EUR"}>{SQUAD_CURRENCIES.map(value => <option key={value}>{value}</option>)}</select></label>
      </>}
      {kind !== "SELL" && <>
        <label>{en ? "Weekly wage paid by your club" : "Salário semanal pago pelo seu clube"}<input name="wage" type="number" min="0" max="1000000000000" step="0.01" defaultValue={plan?.wage?.amount ?? ""} /></label>
        <label>{en ? "Wage currency" : "Moeda do salário"}<select name="wageCurrency" defaultValue={plan?.wage?.currency ?? currency ?? "EUR"}>{SQUAD_CURRENCIES.map(value => <option key={value}>{value}</option>)}</select></label>
      </>}
      {kind.startsWith("LOAN") && <label>{en ? "Loan duration (months)" : "Duração do empréstimo (meses)"}<input name="months" type="number" min="1" max="60" step="1" defaultValue={plan?.loanMonths ?? ""} /></label>}
      <button className="uiButton uiButtonSecondary">{en ? "Save plan" : "Salvar plano"}</button>
    </form>}
  </details>
}
