import assert from "node:assert/strict"
import { test } from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { squadCandidatePresentation } from "../../../lib/squadCandidatePresentation"
import type { SquadMember } from "../../../lib/squadPlanning"

const member: SquadMember = { id: "one", slug: "one", name: "Alexandre Nome Longo", age: 22, club: "Clube com nome longo", position: "MC", secondaryPosition: "PD", secondaryPositions: ["MC", "PD", "ATA", "GOL", "LE"], baseOverall: 80, potential: 87, market: null, weeklyWage: null }
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/SquadCandidateCard")>("app/components/SquadCandidateCard.tsx", {
  "./PlayerImage": ({ alt }: {alt:string}) => createElement("span", null, alt),
  "./SquadCandidateCard.module.css": {},
})
const render = (player: SquadMember, locale: "pt" | "en" = "pt", selected = false) => renderToStaticMarkup(createElement(Card, {player,locale,selected,disabled:false,inspect() {}}))

test("candidate card exposes all confirmed positions, current potential and distinct labelled indicators", () => {
  const html = render({...member,candidatePresentation:squadCandidatePresentation({club:member.club,marketValue:2_500_000,marketCurrency:"EUR",careerEconomicCells:{salary:{value:"€ 12.500/semana",source:"Estimado"},contract:null,clause:{value:"€ 20.000.000",source:"Existing record"}}},"pt","GAME")})
  for (const value of ["22 anos", "Clube com nome longo", "Posição principal", ">MC<", ">PD<", ">ATA<", ">GOL<", ">LE<", "Potencial", ">87<", "Valor de mercado", "€ 2,5M", "Salário semanal", "€ 12,5K", "Estimado", "€ 20M"]) assert(html.includes(value),value)
  assert.equal((html.match(/>PD</g) ?? []).length,1)
  assert.doesNotMatch(html,/Elencos|Squads|sourceUrl|evidence/)
  assert.match(html,/aria-pressed="false"/)
  assert.match(html,/aria-describedby="squad-candidate-one-identity squad-candidate-one-positions squad-candidate-one-ratings squad-candidate-one-context squad-candidate-one-finances"/)
})
test("unknown fields remain unavailable, not zero or an invented potential", () => {
  const html=render({...member,potential:null,age:null,club:null,secondaryPosition:null,secondaryPositions:[]},"en",true)
  for(const value of ["Age not informed","Club not informed","Potential","Weekly salary","Clause not informed","✓ Selected"]) assert(html.includes(value),value)
  assert.doesNotMatch(html,/No clause|€ 0|>87</)
  assert.match(html,/aria-pressed="true"/)
})
test("clause is NONE only for an explicit negative; zero and uncertain semantics remain UNKNOWN", () => {
  for(const value of ["", "—", "€ 0", "€ 0.00", "Clause reported — amount unavailable", "price € 25M"]){
    const data=squadCandidatePresentation({careerEconomicCells:{salary:null,contract:null,clause:{value,source:"record"}}},"en","REAL")
    assert.equal(data.clause.state,"UNKNOWN",value)
  }
  for(const value of ["Sem cláusula","No clause"]){
    const data=squadCandidatePresentation({careerEconomicCells:{salary:null,contract:null,clause:{value,source:"record"}}},"en","REAL")
    assert.equal(data.clause.state,"NONE")
    assert.match(render({...member,candidatePresentation:data},"en"),/No clause/)
  }
})
test("published currencies, estimate and game-reference distinctions survive without proprietary metadata", () => {
  for(const [locale,value,expected] of [["en","USD 25,000/week","USD 25K"],["pt","BRL 25.000/semana","BRL 25K"]] as const){
    const data=squadCandidatePresentation({marketValue:2_000_000,marketCurrency:"GBP",careerEconomicCells:{salary:{value,source:"Game reference — not a verified real contract"},contract:null,clause:{value:"No clause",source:"record"}}},locale,"REAL")
    assert.equal(data.salary?.value,expected);assert.equal(data.salary?.gameReference,true)
    assert.equal(data.market?.value,"GBP 2M")
    const html=render({...member,candidatePresentation:data},locale)
    assert(html.includes(locale==='en'?'Real Life · reference values':'Vida real · valores de referência'))
    assert(!JSON.stringify(data).includes("not a verified real contract"))
  }
})
test("weekly salary does not silently convert an annual figure and game zeros do not leak into REAL", () => {
  const annual=squadCandidatePresentation({careerEconomicCells:{salary:{value:"EUR 52,000/year",source:"record"},contract:null,clause:null}},"en","GAME")
  assert.equal(annual.salary,null)
  const player={gameSalaryZero:true,careerEconomicCells:{salary:null,contract:null,clause:null}}
  assert.equal(squadCandidatePresentation(player,"en","GAME").salary?.value,"€ 0")
  assert.equal(squadCandidatePresentation(player,"en","REAL").salary,null)
})
