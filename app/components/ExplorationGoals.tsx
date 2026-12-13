import type { Locale } from "../../lib/i18n"
import { localizedHref } from "../../lib/i18n"
import { FC_IQ_CODES } from "../../lib/fcIq"
import { englishFcIqRole } from "../../lib/i18n/fcIq"

export default function ExplorationGoals({ locale, fcIqAvailable = false }: { locale: Locale; fcIqAvailable?: boolean }) {
  const pt = locale === "pt"
  const position = <label>{pt ? "Posição" : "Position"}<select name="position">
    {["GOL","LD","LE","ZAG","VOL","MC","MEI","MD","ME","PD","PE","SA","ATA"].map(p => <option key={p}>{p}</option>)}
  </select></label>
  return <section className="explorationGoals" aria-labelledby="exploration-goals">
    <h2 id="exploration-goals">{pt ? "Encontre jogadores para seu plano" : "Find players for your plan"}</h2>
    <p>{pt ? "Valor de mercado Vida Real · salário Game · EUR" : "Real Life market value · Game wage · EUR"}</p>
    <div className="playerDiscoveryGrid">
      <form action={localizedHref(locale, "/jogadores")} data-growth-submit="goal_value">
        <input type="hidden" name="economicContext" value="REAL" />
        <label>{pt ? "Valor de mercado até (€)" : "Market value up to (€)"}<input type="number" name="maxValue" defaultValue="5000000" min="1" max="1000000000" /></label>
        <button>{pt ? "Pesquisar" : "Search"}</button>
      </form>
      <form action={localizedHref(locale, "/jogadores")} data-growth-submit="goal_youth">
        <label>{pt ? "Idade máxima" : "Maximum age"}<input type="number" name="maxAge" defaultValue="21" min="15" max="21" /></label>
        {position}<button>{pt ? "Pesquisar jovens" : "Search young players"}</button>
      </form>
      <form action={localizedHref(locale, "/jogadores")} data-growth-submit="goal_wage">
        <input type="hidden" name="economicContext" value="GAME" />
        <label>{pt ? "Salário semanal até (€)" : "Weekly wage up to (€)"}<input type="number" name="maxWeeklyWage" defaultValue="25000" min="1" max="10000000" /></label>
        <button>{pt ? "Pesquisar salários" : "Search wages"}</button>
      </form>
      {fcIqAvailable && <form action={localizedHref(locale, "/jogadores")} data-growth-submit="goal_role">
        {position}<label>{pt ? "Função FC IQ" : "FC IQ role"}<select name="fcIq">
          {Object.entries(FC_IQ_CODES).map(([code, role]) => <option value={code} key={code}>
            {role.position} · {pt ? role.name : englishFcIqRole(role.name, role.position)} {role.familiarity}
          </option>)}
        </select></label><button>{pt ? "Pesquisar funções" : "Search roles"}</button>
      </form>}
    </div>
  </section>
}
