import test from "node:test"
import assert from "node:assert/strict"
import { jointCatalogFilter } from "../../../lib/jointTransferCatalog"
import { jointFixture, city, benfica } from "../../fixtures/jointTransfer"
import type { GetPlayersParams } from "../../../lib/playerCatalogParams"

const payload = (id: string, club = city) => {
  const p = jointFixture()
  return { ...p, eaPlayerId: id, jointTransfer: { ...p.jointTransfer,
    game: { ...p.jointTransfer.game, state: "CLUB" as const, club, parentClub: null, loan: null },
    real: { ...p.jointTransfer.real!, state: "CLUB" as const, club, parentClub: null, loan: null },
  } }
}
const parameters = (v: unknown): number => v === null || v === undefined ? 0 : Array.isArray(v)
  ? v.reduce((n, x) => n + parameters(x), 0) : typeof v === "object"
    ? Object.values(v).reduce<number>((n, x) => n + parameters(x), 0) : 1

test("combined search/club/league binds the legacy override set only once at full catalogue scale", () => {
  const sample = payload("100000"), rows = Array.from({ length: 23084 }, (_, i) => ({ ...sample, eaPlayerId: String(100000 + i) }))
  rows[0] = payload("100000", benfica)
  const filter = jointCatalogFilter(rows, { membershipContext: "GAME", search: "Target", currentClub: benfica.id, league: benfica.league!.slug! })
  assert(parameters(filter.where) < 32767)
  assert.equal(JSON.stringify(filter.where).match(/notIn/g)?.length, 1)
})

test("a broad club search partitions IDs instead of binding both the full exclusion and full matches", () => {
  const sample = payload("100000"), rows = Array.from({ length: 23084 }, (_, i) => ({ ...sample, eaPlayerId: String(100000 + i) }))
  assert(parameters(jointCatalogFilter(rows, { membershipContext: "GAME", search: city.name }).where) < 32767)
  assert(parameters(jointCatalogFilter(rows, { membershipContext: "REAL", search: "Target", clubState: "CLUB" }).where) < 32767)
})

type Row = { externalId: string | null; name: string; nationality: string; clubId: string; club: { name: string; league: { slug: string } } }
function matches(row: unknown, where: unknown): boolean {
  if (where === null) return row === null
  if (typeof where !== "object" || !where) return row === where
  const obj = where as Record<string, unknown>, value = row as Record<string, unknown>
  return Object.entries(obj).every(([key, clause]) => {
    if (key === "AND") return (Array.isArray(clause) ? clause : [clause]).every(w => matches(row, w))
    if (key === "OR") return (clause as unknown[]).some(w => matches(row, w))
    if (key === "in") return (clause as unknown[]).includes(row)
    if (key === "notIn") return row !== null && !(clause as unknown[]).includes(row)
    if (key === "contains") return typeof row === "string" && row.toLowerCase().includes(String(clause).toLowerCase())
    if (key === "mode") return true
    if (key === "is") return matches(row, clause)
    return matches(value?.[key], clause)
  })
}

test("factoring preserves selected clubs, name search, legacy/null IDs and intersected filters", () => {
  const p = payload("100000", benfica), q = payload("100001", city), rows: Row[] = [
    { externalId: p.eaPlayerId, name: "Target", nationality: "Argentina", clubId: city.id, club: { name: city.name, league: { slug: city.league!.slug! } } },
    { externalId: q.eaPlayerId, name: "Target", nationality: "England", clubId: benfica.id, club: { name: benfica.name, league: { slug: benfica.league!.slug! } } },
    { externalId: "999999", name: "Target", nationality: "England", clubId: benfica.id, club: { name: benfica.name, league: { slug: benfica.league!.slug! } } },
    { externalId: null, name: "Legacy", nationality: "Portugal", clubId: benfica.id, club: { name: benfica.name, league: { slug: benfica.league!.slug! } } },
  ]
  for (const context of ["GAME", "REAL"] as const) for (const search of [undefined, "Target", benfica.name, city.name])
    for (const current of [undefined, city, benfica]) for (const league of [undefined, city.league!.slug!, benfica.league!.slug!]) {
      const params: GetPlayersParams = { membershipContext: context, search, currentClub: current?.id, league }
      const filter = jointCatalogFilter([p, q], params)
      for (const row of rows) {
        const selected = row.externalId === p.eaPlayerId ? benfica : row.externalId === q.eaPlayerId ? city : null
        const club = selected ?? { id: row.clubId, name: row.club.name, league: row.club.league }
        // This layer resolves membership. The shared outer SQL now applies
        // name/nationality intent once, against the selected native identity.
        const expected = (context === "GAME" || !!selected) && (!current || club.id === current.id) && (!league || club.league?.slug === league)
        assert.equal(filter.where.every(w => matches(row, w)), expected, JSON.stringify({ params, row }))
      }
    }
})
