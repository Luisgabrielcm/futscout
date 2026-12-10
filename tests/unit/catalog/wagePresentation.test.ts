import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { displaySalary } from "../../../lib/playerCareerPresentation"
import { careerEconomicCells } from "../../../lib/fc27Economics"
import type { VerifiedSalary } from "../../../types/playerCareer"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"
import { mapDatabasePlayer } from "../../../mappers/mapDatabasePlayer"
import { formatCurrency } from "../../../utils/formatCurrency"

const { default: Career } = loadCatalogModule<typeof import("../../../app/components/PlayerCareer")>("app/components/PlayerCareer.tsx", {})
const { default: Card } = loadCatalogModule<typeof import("../../../app/components/PlayerCard")>("app/components/PlayerCard.tsx", {
  "./PlayerActions": () => null, "../../utils/formatCurrency": { formatCurrency },
})
const observed: VerifiedSalary = {
  amount: 1234.56, currency: "EUR", period: "week", source: "Synthetic public salary source",
  nature: "OBSERVED", publicationAllowed: true,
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

  test(`${locale}: card shows the original currency with weekly label and keeps annual units`, () => {
    const weekly = { ...observed, amount: 95000, currency: "GBP" }
    const annual = { ...weekly, period: "year" as const }
    const { profile, card } = render(weekly)
    const expected = locale === "pt" ? "£ 95.000" : "£95,000"
    const weeklyLabel = locale === "pt" ? "Salário semanal" : "Weekly wage"
    assert.ok(card.includes(`<span>${weeklyLabel}</span> <strong>${expected}</strong>`))
    assert.ok(profile.includes(`<dt>${weeklyLabel}</dt><dd>${expected}</dd>`))
    assert.doesNotMatch(card, /\/\s*(?:semana|week)|Synthetic public salary source/)
    assert.doesNotMatch(profile, /Synthetic public salary source/)
    assert.ok(render(annual).card.includes(`<strong>${expected} / ${locale === "pt" ? "ano" : "year"}</strong>`))
    assert.ok(displaySalary({ ...observed, amount: 0 }, locale))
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
    const expected = locale === "pt" ? "€ 600.962" : "€600,962"
    assert.ok(html.includes(`<strong>${expected}</strong>`))
    assert.doesNotMatch(html, /EA SPORTS FC 27|\/semana|\/week/)
  })

  test(`${locale}: absent or unauthorized salaries stay unavailable and never leak their amount or source`, () => {
    for (const candidate of [undefined, null, { ...observed, publicationAllowed: false },
      { ...observed, nature: undefined } as unknown as VerifiedSalary,
      { ...observed, publicationAllowed: undefined } as unknown as VerifiedSalary,
      { ...observed, source: "" }]) {
      assert.equal(displaySalary(candidate, locale), null)
      const { profile, card } = render(candidate)
      assert.match(card, /<p class="cardSalary">[^]*?<strong>—<\/strong><\/p>/)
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
