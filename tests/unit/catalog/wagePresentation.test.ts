import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { displaySalary } from "../../../lib/playerCareerPresentation"
import { careerEconomicCells } from "../../../lib/fc27Economics"
import { wagePresentation, type PublishedWage } from "../../../lib/wagePublication"
import type { VerifiedSalary } from "../../../types/playerCareer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { formatCurrency, formatPublishedMoney } from "../../../utils/formatCurrency"

const { default: Career } = loadCatalogModule<typeof import("../../../app/components/PlayerCareer")>("app/components/PlayerCareer.tsx", {})
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>("app/components/PlayerCard.tsx", {
  "./PlayerActions": () => null, "../../utils/formatCurrency": { formatCurrency, formatPublishedMoney },
})
const observed: VerifiedSalary = {
  amount: 1234.56, currency: "EUR", period: "week", source: "Synthetic public salary source",
  nature: "OBSERVED", publicationAllowed: true,
}
const cardWage = (html: string) => {
  const field = html.match(/<p class="cardSalary economicField"[^>]*><span class="economicLabel">([^<]*)<\/span><strong class="economicValue cardMoney">([^<]*)<\/strong><\/p>/)
  assert(field, "Missing weekly wage field")
  return { label: field[1], value: field[2] }
}

for (const locale of ["pt", "en"] as const) {
  const render = (salary?: VerifiedSalary | null) => {
    const profile = renderToStaticMarkup(createElement(Career, {
      locale, catalogClub: "EA fixture club", data: { source: "synthetic career source", salary },
    }))
    const card = renderToStaticMarkup(createElement(Card, {
      ...mapDatabasePlayer(catalogPlayer()), club: null, locale, salary,
    }))
    return { profile, card }
  }

  test(`${locale}: card shows original currency with a short label and keeps annual units`, () => {
    const weekly = { ...observed, amount: 95000, currency: "GBP" }
    const annual = { ...weekly, period: "year" as const }
    const { profile, card } = render(weekly)
    const weeklyLabel = locale === "pt" ? "Salário semanal" : "Weekly salary"
    assert.deepEqual(cardWage(card), { label: weeklyLabel, value: "GBP 95K" })
    assert.ok(profile.includes(`<dt>${weeklyLabel}</dt><dd>GBP 95K</dd>`))
    assert.doesNotMatch(card, /\/\s*(?:semana|week)|Synthetic public salary source/)
    assert.doesNotMatch(profile, /Synthetic public salary source/)
    assert.equal(cardWage(render(annual).card).value, `GBP 95K / ${locale === "pt" ? "ano" : "year"}`)
    assert.ok(displaySalary({ ...observed, amount: 0 }, locale))
  })

  test(`${locale}: weekly wage types use one short label without changing amounts`, () => {
    const player = mapDatabasePlayer(catalogPlayer())
    const base: PublishedWage = { playerId: player.id, weeklyEur: 629383, kind: "ESTIMATE", source: "FutScout",
      period: null, confidence: "LOW", contractVerified: false }
    const researched = { ...base, kind: "RESEARCHED", source: "External", sourceUrl: "https://example.invalid/salary" } as const
    const classification = { taxType: "GROSS", composition: "BASE", method: "RESEARCHED_REFERENCE" } as const
    const cases = [
      { wage: { ...researched, classification }, pt: "Salário semanal bruto", en: "Gross weekly salary" },
      { wage: { ...researched, classification: { ...classification, taxType: "NET" } }, pt: "Salário semanal líquido", en: "Net weekly salary" },
      { wage: { ...researched, classification: { ...classification, taxType: "UNKNOWN" } },
        pt: "Referência salarial semanal — base tributária não confirmada", en: "Weekly salary reference — tax basis unconfirmed" },
      { wage: { ...base, kind: "MANUAL", classification: { taxType: "UNKNOWN", composition: "UNKNOWN", method: "MANUAL_ENTRY" } },
        pt: "Salário semanal cadastrado — composição não confirmada", en: "Entered weekly salary — composition unconfirmed" },
      { wage: { ...base, kind: "HISTORICAL_REFERENCE", source: "FootyStats" },
        pt: "Referência salarial semanal — composição não confirmada", en: "Weekly salary reference — composition unconfirmed" },
      { wage: { ...base, simulationOnly: true },
        pt: "Estimativa salarial semanal para simulação", en: "Weekly salary estimate for simulation" },
      { wage: base, pt: "Salário semanal estimado — composição não confirmada", en: "Estimated weekly salary — composition unconfirmed" },
    ] as const satisfies readonly { wage: PublishedWage; pt: string; en: string }[]
    const expected = locale === "pt" ? "€ 629.383" : "€ 629,383"
    for (const { wage } of cases) {
      const html = renderToStaticMarkup(createElement(Card, { ...player, club: null, locale, wage }))
      assert.deepEqual(cardWage(html), { label: locale === "pt" ? "Salário semanal" : "Weekly salary",
        value: locale === "pt" ? "€ 629,4K" : "€ 629.4K" })
      assert.doesNotMatch(html, /\/\s*(?:semana|week)|example\.invalid|FootyStats/)
      assert.equal(wagePresentation(wage, player.id, locale)?.value, `${expected}/${locale === "pt" ? "semana" : "week"}`)
    }
  })

  test(`${locale}: FC27 card keeps the published amount without a source or repeated weekly unit`, () => {
    const careerEconomicCellsForCard = careerEconomicCells({
      source: "EA SPORTS FC 27", salary: { amount: 600962, currency: "EUR", period: "WEEK" },
      contractYear: null, clause: { status: "UNKNOWN", amount: null, currency: null },
    }, locale, "GAME")
    const html = renderToStaticMarkup(createElement(Card, {
      ...mapDatabasePlayer(catalogPlayer()), club: "Fixture club", locale,
      careerEconomicCells: careerEconomicCellsForCard,
    }))
    const expected = "€ 601K"
    assert.equal(cardWage(html).value, expected)
    assert.doesNotMatch(html, /EA SPORTS FC 27|\/semana|\/week/)
  })

  test(`${locale}: absent or unauthorized salaries stay unavailable and never leak their amount or source`, () => {
    for (const candidate of [undefined, null, { ...observed, publicationAllowed: false },
      { ...observed, nature: undefined } as unknown as VerifiedSalary,
      { ...observed, publicationAllowed: undefined } as unknown as VerifiedSalary,
      { ...observed, source: "" }]) {
      assert.equal(displaySalary(candidate, locale), null)
      const { profile, card } = render(candidate)
      assert.equal(cardWage(card).value, "—")
      for (const html of [profile, card]) assert.doesNotMatch(html, /1[.,]234|Synthetic public salary source/)
    }
  })

  test(`${locale}: provider and FutScout estimates cannot be relabeled as observed or published by a permission flag`, () => {
    for (const nature of ["PROVIDER_ESTIMATE", "FUTSCOUT_ESTIMATE"] as const) {
      const estimate = { ...observed, nature }
      assert.equal(displaySalary(estimate, locale), null)
      const { profile, card } = render(estimate)
      for (const html of [profile, card]) assert.doesNotMatch(html, /1[.,]234|Synthetic public salary source/)
    }
  })
}

test("invalid salary values, units and malformed provenance fail closed without conversion or fallback", () => {
  for (const patch of [{ amount: NaN }, { amount: Infinity }, { amount: -1 }, { amount: Number.MAX_SAFE_INTEGER + 1 },
    { currency: "ZZZ" }, { currency: "eur" }, { period: "month" }, { source: undefined }, { nature: "EA_CAREER" }]) {
    assert.equal(displaySalary({ ...observed, ...patch } as VerifiedSalary, "en"), null)
  }
})

test("salary source is absent from profile HTML", () => {
  const html = renderToStaticMarkup(createElement(Career, {
    locale: "en", catalogClub: null, data: { source: "synthetic", salary: { ...observed, source: "<script>synthetic</script>" } },
  }))
  assert.doesNotMatch(html, /<script>/)
  assert.doesNotMatch(html, /&lt;script|synthetic/)
})
