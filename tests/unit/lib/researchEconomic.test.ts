import assert from "node:assert/strict"
import { test } from "node:test"
import { randomUUID } from "node:crypto"
import { formatResearchContract, normalizeResearchSalary, parseResearchPayload, prepareResearchCommand, researchFixedSalary, researchWage } from "../../../lib/researchEconomic"
import { publicClause, publicContractUntil, publicEconomicOverlay } from "../../../lib/publicEconomicOverlay"
import { wagePresentation } from "../../../lib/wagePublication"

const base = { playerId: "p", eaId: "123", clubId: "c", sourceUrl: "https://example.test/a",
  sourcePublishedOn: "2026-11-01", capturedOn: "2026-11-08", classification: "OFFICIAL" as const,
  field: "CONTRACT" as const, action: "PUBLISH" as const, requestId: randomUUID(), expectedHeadRevision: 0 }

test("an explicitly absent legacy club is valid; an omitted or malformed binding is not", () => {
  const command = { ...base, payload: { until: "2029", precision: "YEAR" } }
  const absent = prepareResearchCommand({ ...command, clubId: null })
  assert.equal(absent.clubId, null)
  assert.notEqual(absent.requestHash, prepareResearchCommand(command).requestHash)
  for (const clubId of [undefined, "", 0, {}])
    assert.throws(() => prepareResearchCommand({ ...command, clubId } as never), /RESEARCH_COMMAND_INVALID/)
})

test("confirmed absence of a clause is publishable and readable without inventing a zero amount", () => {
  const absent = { status: "NO" as const, amount: null, currency: null, conditions: null, validUntil: null }
  for (const action of ["RECORD", "PUBLISH", "ROLLBACK"] as const)
    assert.deepEqual(parseResearchPayload("CLAUSE", action, absent), absent)
  const command = prepareResearchCommand({ ...base, field: "CLAUSE", payload: absent })
  assert.deepEqual(command.payload, absent)
  const read = parseResearchPayload("CLAUSE", "PUBLISH", command.payload)
  const overlay = publicEconomicOverlay(undefined, { clause: read as typeof absent })
  assert.equal(publicClause(overlay, "pt"), "Sem cláusula")
  assert.equal(publicClause(overlay, "en"), "No clause")
  const manual = { revisions: { CLAUSE: 1 }, clause: { ...absent, status: "YES" as const,
    amount: "1000000", currency: "EUR" } }
  assert.equal(publicClause(publicEconomicOverlay(manual, { clause: absent }), "pt"),
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "EUR" }).format(1000000))
})

test("unknown or malformed absence cannot be published as no clause", () => {
  const absent = { status: "NO", amount: null, currency: null, conditions: null, validUntil: null }
  for (const payload of [{ ...absent, amount: "0" }, { ...absent, currency: "EUR" },
    { ...absent, conditions: "Unverified" }, { ...absent, validUntil: "2027-06-30" },
    { ...absent, status: "UNKNOWN" }, { ...absent, status: "YES" },
    { ...absent, status: "YES", amount: "0", currency: "EUR" }])
    assert.throws(() => parseResearchPayload("CLAUSE", "PUBLISH", payload))
  assert.equal((parseResearchPayload("CLAUSE", "RECORD", { ...absent, status: "UNKNOWN" }) as { status: string }).status, "UNKNOWN")
  assert.throws(() => prepareResearchCommand({ ...base, field: "CLAUSE", payload: absent, sourceUrl: "http://example.test" }))
})

test("research evidence validates precision, provenance and salary composition", () => {
  assert.equal(formatResearchContract({ until: "2030", precision: "YEAR" }, "pt"), "2030")
  assert.equal(formatResearchContract({ until: "2030-06", precision: "MONTH" }, "pt"), "06/2030")
  assert.throws(() => parseResearchPayload("CONTRACT", "PUBLISH", { until: "2030-02-31", precision: "DAY" }))
  assert.throws(() => parseResearchPayload("SALARY", "PUBLISH", { weeklyEur: "500", taxType: "GROSS", composition: "BASE" }))
  assert.deepEqual(parseResearchPayload("SALARY", "RECORD", { weeklyAmount: "500", currency: "EUR", taxType: "GROSS", composition: "BASE" }),
    { weeklyAmount: "500", currency: "EUR", taxType: "GROSS", composition: "BASE" })
  assert.deepEqual(parseResearchPayload("SALARY", "PUBLISH", { weeklyAmount: "500", currency: "EUR", taxType: "GROSS", composition: "BASE" }),
    { weeklyAmount: "500", currency: "EUR", taxType: "GROSS", composition: "BASE" })
  assert.deepEqual(parseResearchPayload("SALARY", "PUBLISH", { weeklyAmount: "500", currency: "EUR", taxType: "NET", composition: "BASE" }),
    { weeklyAmount: "500", currency: "EUR", taxType: "NET", composition: "BASE" })
  const net = { weeklyAmount: "500", weeklyEur: "500", currency: "EUR", taxType: "NET", composition: "BASE",
    season: "2026-2027", fx: null }
  assert.deepEqual(parseResearchPayload("SALARY", "PUBLISH", net), net)
  const gbp = { weeklyAmount: "834.15", weeklyEur: "1000", currency: "GBP", taxType: "GROSS", composition: "BASE",
    season: "2026-2027", fx: { unitsPerEur: "0.83415", asOf: "2026-11-06", sourceUrl: "https://www.ecb.europa.eu/rates" } }
  assert.deepEqual(parseResearchPayload("SALARY", "PUBLISH", gbp), gbp)
  assert.throws(() => parseResearchPayload("SALARY", "PUBLISH", { ...gbp, fx: null }))
  assert.throws(() => parseResearchPayload("SALARY", "PUBLISH", { ...gbp, weeklyEur: "1100" }))
  assert.throws(() => parseResearchPayload("SALARY", "PUBLISH", { ...gbp,
    fx: { ...gbp.fx, sourceUrl: "https://user:secret@example.test/rates" } }))
  assert.deepEqual(normalizeResearchSalary({ amount: "52000", period: "YEAR", currency: "EUR", taxType: "NET",
    composition: "BASE", season: "2026-2027", fx: null }),
  { weeklyAmount: "1000.00", weeklyEur: "1000.00", originalAmount: "52000", originalPeriod: "YEAR",
    currency: "EUR", taxType: "NET", composition: "BASE", season: "2026-2027", fx: null })
  assert.equal(normalizeResearchSalary({ amount: "4333.33", period: "MONTH", currency: "EUR", taxType: "UNKNOWN",
    composition: "UNKNOWN", season: "2026-2027", fx: null }).weeklyAmount, "1000.00")
  assert.throws(() => prepareResearchCommand({ ...base, sourceUrl: "http://example.test", payload: { until: "2030", precision: "YEAR" } }))
  const first = prepareResearchCommand({ ...base, payload: { until: "2030", precision: "YEAR" } })
  const second = prepareResearchCommand({ ...base, payload: { precision: "YEAR", until: "2030" } })
  assert.equal(first.requestHash, second.requestHash)
})

test("manual values dominate researched contract, clause and wage", () => {
  const research = { contract: { until: "2030", precision: "YEAR" as const },
    clause: { status: "YES" as const, amount: "1000000", currency: "EUR", conditions: null, validUntil: null },
    salary: { value: { weeklyEur: "1000", taxType: "GROSS" as const, composition: "TOTAL" as const },
      classification: "REPORTED" as const, sourceUrl: "https://example.test/a", sourcePublishedOn: "2026-11-01" } }
  const manual = { revisions: { CONTRACT: 1, CLAUSE: 1 },
    contract: { start: null, until: "2029-06-30", renewed: null },
    clause: { status: "NO" as const, amount: null, currency: null, conditions: null, validUntil: null } }
  const merged = publicEconomicOverlay(manual, research)
  assert.equal(publicContractUntil(merged, "pt"), "30/06/2029")
  assert.equal(publicClause(merged, "pt"), "Sem cláusula")
  assert.equal(publicContractUntil(publicEconomicOverlay(undefined, research), "pt"), "2030")
  const wage = researchWage("p", research)
  assert.match(wagePresentation(wage, "p", "pt")?.label ?? "", /pesquisado/)
  assert.equal(wagePresentation(wage, "wrong", "pt"), null)
  assert.equal(researchWage("p", { salary: { ...research.salary, value: { ...research.salary.value, composition: "BASE" } } }), undefined)
  const fixed = { salary: { value: { weeklyAmount: "300577", currency: "EUR" as const,
    taxType: "GROSS" as const, composition: "BASE" as const }, sourceUrl: "https://example.test/a",
    classification: "ESTIMATED" as const, sourcePublishedOn: null } }
  assert.equal(researchWage("p", fixed), undefined)
  assert.equal(researchFixedSalary(fixed, "pt")?.value, "€ 300.577/semana")
  assert.equal(researchFixedSalary({ salary: { ...fixed.salary, value: { ...fixed.salary.value, taxType: "NET" } } }, "pt")?.title, "Salário semanal estimado")
  const researchedNet = researchWage("p", { salary: { value: { weeklyAmount: "500", weeklyEur: "500",
    currency: "EUR", taxType: "NET", composition: "BASE", season: "2026-2027", fx: null },
    sourceUrl: "https://example.test/salary", sourcePublishedOn: null } })
  assert.equal(researchedNet?.weeklyEur, 500)
  assert.match(wagePresentation(researchedNet, "p", "pt")?.title ?? "", /líquido/i)
  assert.match(wagePresentation(researchedNet, "p", "pt")?.detail ?? "", /Base/)
})

test("original salary currencies preserve unknown composition without inventing EUR or bonus exclusions", () => {
  for (const currency of ["EUR", "GBP", "USD", "BRL"] as const) {
    const raw = { weeklyAmount: "95000.25", currency, taxType: "UNKNOWN" as const, composition: "UNKNOWN" as const }
    const parsed = parseResearchPayload("SALARY", "PUBLISH", raw)
    assert.deepEqual(parsed, raw)
    const research = { salary: { value: raw, classification: "ESTIMATED" as const, sourceUrl: "https://example.test/pay", sourcePublishedOn: null } }
    assert.equal(researchWage("p", research), undefined)
    const display = researchFixedSalary(research, "pt")
    const symbol = { EUR: "€", GBP: "£", USD: "$", BRL: "R$" }[currency]
    assert.equal(display?.value, `${symbol} 95.000`)
    assert.equal(researchFixedSalary(research, "en")?.value, `${symbol} 95,000`)
    assert.match(display?.detail ?? "", /sem conversão/)
    assert.doesNotMatch(display?.detail ?? "", /bônus excluídos/)
  }
  for (const raw of [{ weeklyAmount: "0", currency: "GBP" }, { weeklyAmount: "-5", currency: "EUR" },
    { weeklyAmount: "500", currency: "XYZ" }, { weeklyAmount: "500", currency: "BRL", weeklyEur: "100" }])
    assert.throws(() => parseResearchPayload("SALARY", "PUBLISH", { taxType: "UNKNOWN", composition: "UNKNOWN", ...raw }))
})

test("explicit undated EUR references render without inventing a salary season or changing legacy raw references", () => {
  const payload = { weeklyAmount: "1234.56", currency: "EUR", taxType: "UNKNOWN", composition: "UNKNOWN",
    periodUnknown: true }
  const parsed = parseResearchPayload("SALARY", "PUBLISH", payload)
  assert.deepEqual(parsed, payload)
  const command = prepareResearchCommand({ ...base, field: "SALARY", classification: "ESTIMATED", payload })
  assert.deepEqual(command.payload, payload)
  const wage = researchWage("p", { salary: { value: parsed as never,
    sourceUrl: "https://example.test/pay", sourcePublishedOn: "2026-12-01" } })
  assert.equal(wage?.weeklyEur, 1234.56)
  assert.equal(wage?.period, null)
  assert.equal(wage?.confidence, "LOW")
  const presentation = wagePresentation(wage, "p", "pt")
  assert.match(presentation?.detail ?? "", /período não informado/)
  assert.doesNotMatch(presentation?.detail ?? "", /2026/)
  assert.match(presentation?.label ?? "", /baixa confiança/)
  for (const invalid of [{ ...payload, periodUnknown: false }, { ...payload, currency: "GBP" },
    { ...payload, season: "2026" }, { ...payload, fx: null }, { ...payload, weeklyAmount: "0" },
    { ...payload, weeklyEur: "1234.56", season: "2026", fx: null }])
    assert.throws(() => parseResearchPayload("SALARY", "PUBLISH", invalid))
  const legacy = { weeklyAmount: "1234.56", currency: "EUR", taxType: "UNKNOWN", composition: "UNKNOWN" }
  assert.equal(researchWage("p", { salary: { value: legacy as never,
    sourceUrl: "https://example.test/pay", sourcePublishedOn: null } }), undefined)
})
