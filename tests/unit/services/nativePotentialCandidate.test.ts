import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import ts from "typescript"
import { Prisma } from "../../../app/generated/prisma/client"
import * as searchSql from '../../../lib/searchSql'
import * as nationalityMembership from '../../../lib/nationalityMembership'

const entries = [{ eaId: "native90", potential: 90 }, { eaId: "native75", potential: 75 }]
const native = {
  nativeProfile: (id: string) => {
    const row = entries.find(v => v.eaId === id)
    return row ? { eaPotential: row.potential } : null
  },
  nativePotentialIds: (min?: number, max?: number) => entries.filter(v =>
    (min === undefined || v.potential >= min) && (max === undefined || v.potential <= max)).map(v => v.eaId),
  nativePotentialJson: () => JSON.stringify(entries),
}
function load<T>(file: string, selection: unknown = null): T {
  const output = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const compiledModule = { exports: {} }
  runInNewContext(output, { module: compiledModule, exports: compiledModule.exports, require: (name: string) => {
    if (name.endsWith('/searchSql')) return searchSql
    if (name.endsWith('/nationalityMembership')) return nationalityMembership
    if (name.endsWith("/nativeFc27Profile.server")) return native
    if (name.endsWith("/selectedEaCatalog.server")) return { selectedEaCatalog: () => selection, selectedEaPlayer: () => null }
    if (name.endsWith("/indexedCatalogueRead")) return { indexedCatalogueReadsEnabled: () => false }
    if (name.endsWith("/selectedGameStyles")) return { selectedGameStylePlayers: () => [] }
    if (name.endsWith("/realEconomicGameFallback")) return { gameMarketReferenceEur: () => undefined }
    if (name.endsWith("/prismaReadOnly")) return {}
    if (name.endsWith("/nationalitySearch")) return { nationalitySearchAliases: () => [],nationalityFilterAliases:()=>[] }
    if (name.endsWith("/prisma/client")) return { Prisma }
    if (name.endsWith("/economicData/catalog")) return { marketValueSql: Prisma.sql`market_value` }
    throw new Error(`Unexpected dependency ${name}`)
  } })
  return compiledModule.exports as T
}
const reader = load<typeof import("../../../lib/futscoutPotential/read")>("lib/futscoutPotential/read.ts")
const catalog = load<typeof import("../../../lib/futscoutPotential/catalog")>("lib/futscoutPotential/catalog.ts")

test('Game country filtering uses verified native IDs; Real keeps its own nationality', () => {
  const row = { playerId: 'p123', birthDate: '2000-01-01', available: true, overall: 80, position: 'MC', positions: [],
    attributes: {}, club: null, gameNationality: 'Congo', gameNationalityEaId: 107 }
  const selected = load<typeof import('../../../lib/futscoutPotential/catalog')>('lib/futscoutPotential/catalog.ts', {
    edition: 'FC27', players: { '123': row, '124': { ...row, playerId: 'p124', gameNationalityEaId: 110 } },
  })
  const game = selected.potentialPageSql({ membershipContext: 'GAME', nationality: 'Republic of the Congo' })
  assert(game.values.some(value => Array.isArray(value) && JSON.stringify(value) === '["123"]'))
  assert(game.values.includes('Republic of the Congo'))
  assert.match(game.sql, /sel\."playerId"=p.id AND sel.birth=p\."dateOfBirth"::date/)
  const real = selected.potentialPageSql({ membershipContext: 'REAL', economicContext: 'REAL', nationality: 'Republic of the Congo' })
  assert.doesNotMatch(real.sql, /WHEN sel\."eaId"=ANY/)
})

test("baseline potential wins without model E, preserving old storage only as metadata", () => {
  const result = reader.readFutscoutPotential({ externalId: "native90", potential: 99,
    currentFutscoutPotential: { estimate: { modelVersion: "potential-model-e-v1", status: "EXPERIMENTAL", inputOverall: 91, potentialRaw: 98 } } })
  assert.equal(result.potential, 90)
  assert.equal(result.legacyPotential, 99)
  assert.equal(result.futscoutPotential, null)
  assert.equal(result.potentialReadState, "READY")
})

test("outside population, null and omitted EA IDs preserve Player.potential without any estimate", () => {
  for (const externalId of ["outside", null, undefined]) {
    assert.equal(reader.readFutscoutPotential({ externalId, potential: 82 }).potential, 82)
    assert.equal(reader.readFutscoutPotential({ externalId, potential: null }).potential, null)
  }
})

// Evaluate the supported Prisma scalar/logical predicates against small fixtures.
// This catches fallback leakage (known native IDs must never match legacy values).
function matches(row: { externalId: string | null; potential: number | null }, value: unknown): boolean {
  const w = value as Record<string, unknown>
  if (w.OR && !(w.OR as unknown[]).some(v => matches(row, v))) return false
  if (w.AND && !(w.AND as unknown[]).every(v => matches(row, v))) return false
  if (Object.hasOwn(w, "externalId")) {
    if (w.externalId === null) { if (row.externalId !== null) return false }
    else {
      const f = w.externalId as { in?: string[]; notIn?: string[] }
      if (f.in && (row.externalId === null || !f.in.includes(row.externalId))) return false
      if (f.notIn && (row.externalId === null || f.notIn.includes(row.externalId))) return false
    }
  }
  if (w.potential) {
    const f = w.potential as { gte?: number; lte?: number }
    if (row.potential === null || (f.gte !== undefined && row.potential < f.gte) || (f.lte !== undefined && row.potential > f.lte)) return false
  }
  return true
}

test("range filters equal native-first profile values including null IDs and exact inclusive boundaries", () => {
  const rows = [
    { externalId: "native90", potential: 99 }, { externalId: "native75", potential: 95 },
    { externalId: "outside", potential: 92 }, { externalId: null, potential: 90 },
    { externalId: "missing", potential: null },
  ]
  for (const [min, max] of [[90, 90], [90, 95], [undefined, 75], [92, undefined], [100, 110], [95, 90]] as const) {
    const where = catalog.potentialWhere(min, max)
    for (const row of rows) {
      const potential = reader.readFutscoutPotential(row).potential
      assert.equal(matches(row, where), potential !== null && (min === undefined || potential >= min) && (max === undefined || potential <= max))
    }
  }
  assert.equal(JSON.stringify(catalog.potentialWhere()), "{}")
})

test("SQL binds native JSON once, preserves search, range before page, null order and stable ties", () => {
  for (const sort of ["potential-asc", "potential-desc", "value-asc", "value-desc"] as const) {
    const q = catalog.potentialPageSql({ sort, search: "a%'", minPotential: 90, maxPotential: 95, page: 3, pageSize: 10 })
    assert.match(q.sql, /LEFT JOIN json_to_recordset\(\?::json\) AS nativep\("eaId" text,potential int\)/)
    assert.match(q.sql, /nativep\."eaId"=p\."externalId"/)
    assert.match(q.sql, /COALESCE\(nativep\.potential,p\.potential\)/)
    assert.doesNotMatch(q.sql, /PlayerFutscoutPotential|potentialRaw|modelVersion|a%'/)
    assert.equal(q.values.filter(v => v === native.nativePotentialJson()).length, 1)
    assert.ok(q.values.includes("% a%"))
    assert.match(q.sql, /WHERE (?:score|"potentialScore")>=\? AND (?:score|"potentialScore")<=\?\s+ORDER BY/)
    assert.match(q.sql, new RegExp(`ORDER BY score ${sort.endsWith("asc") ? "ASC" : "DESC"} NULLS LAST`))
    assert.match(q.sql, /"officialOverall" DESC,name ASC,id ASC\s+LIMIT \? OFFSET \?/)
    assert.deepEqual(q.values.slice(-4), [90, 95, 10, 20])
  }
})
