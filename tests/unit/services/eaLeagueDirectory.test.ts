import assert from "node:assert/strict"
import { test } from "node:test"
import { eaLeagueDirectoryEvidence, eligibleEaDirectoryLeagues, eaDirectoryLeagueIdentityWhere } from "../../../lib/eaLeagueDirectory"
import * as directory from "../../../lib/directoryCatalogParams"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"

const snapshot = { ...eaLeagueDirectoryEvidence }
const native = eligibleEaDirectoryLeagues(snapshot)
const plain = (value: unknown) => JSON.parse(JSON.stringify(value))

test("the verified FC27 snapshot reuses 34 exact EA league identities, never club-only groups", () => {
  assert.equal(native.length, 34)
  for (const key of ["id", "slug", "eaId"] as const) assert.equal(new Set(native.map(row => row[key])).size, 34)
  assert(native.some(row => row.slug === "premier-league" && row.eaId === 13))
  for (const slug of ["brasileirao-serie-a", "resto-do-mundo", "hellas-liga", "uefa-champions-league"])
    assert(!native.some(row => row.slug === slug))
  assert.deepEqual(eaDirectoryLeagueIdentityWhere(snapshot), { OR: native.map(({ id, slug }) => ({ id, slug })) })
})

test("missing, different and unaudited editions/snapshots fail closed", () => {
  assert.deepEqual(eligibleEaDirectoryLeagues(null), [])
  for (const changed of [{ edition: "FC28" }, { version: "1203" }, { sourceSha256: "a".repeat(64) }, { snapshotId: "b".repeat(64) }]) {
    const other = { ...snapshot, ...changed }
    assert.deepEqual(eligibleEaDirectoryLeagues(other), [])
    assert.deepEqual(eaDirectoryLeagueIdentityWhere(other), { OR: [] })
  }
})

type Row = { id: string; slug: string; name: string; country: string; _count: { clubs: number } }
type Query = { where: { OR: { id: string; slug: string }[]; name?: { contains: string } }; take?: number; skip?: number }
function fixture(options: { snapshot?: typeof snapshot | null; rebound?: boolean; realName?: boolean } = {}) {
  const rows: Row[] = native.map(row => ({ id: row.id, slug: row.slug,
    name: options.realName && row.eaId === 13 ? "Premier League Real" : row.name, country: "verified-country", _count: { clubs: 7 } }))
  rows.push(
    { id: "greek-real", slug: "hellas-liga", name: "Hellas Liga", country: "Greece", _count: { clubs: 5 } },
    { id: "brazil-real", slug: "brasileirao-serie-a", name: "Brasileirão Série A", country: "Brazil", _count: { clubs: 14 } },
    { id: "same-name", slug: "unverified-premier", name: "Premier League", country: "Other", _count: { clubs: 20 } },
  )
  if (options.rebound) rows[0].slug = "unexpected-identity"
  const queries: Query[] = [], assetContexts: string[] = []
  const matches = (q: Query) => rows.filter(row => q.where.OR.some(identity => identity.id === row.id && identity.slug === row.slug)
    && (!q.where.name || row.name.toLowerCase().includes(q.where.name.contains.toLowerCase())))
  const service = loadCatalogModule<typeof import("../../../services/leagueService")>("services/leagueService.ts", {
    "server-only": {},
    "../lib/prisma": { prisma: { league: {
      count: async (q: Query) => { queries.push(q); return matches(q).length },
      findMany: async (q: Query) => { queries.push(q); return matches(q).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
        .slice(q.skip ?? 0, q.take === undefined ? undefined : (q.skip ?? 0) + q.take) },
    } } },
    "../lib/directoryCatalogParams": directory,
    "../lib/selectedEaCatalog.server": { selectedEaCatalog: () => options.snapshot === undefined ? snapshot : options.snapshot },
    "../lib/futscoutPotential/catalog": { readCatalogueQuery: (read: () => unknown) => read() },
    "./clubService": {}, "./playerService": {},
    "./clubMembershipCatalog.server": { getClubMembershipIndex: async () => new Map([["greek-club", {}], ["brazil-club", {}]]) },
    "./brandAssetReadService": { getBrandAssetsForEntities: async ({ context }: { context: string }) => {
      assetContexts.push(context); return { leagues: new Map() }
    } },
  })
  return { service, queries, assetContexts }
}

test("Game and Real apply eligibility before search, counts and pages, in both languages", async () => {
  for (const context of ["GAME", "REAL"] as const) for (const locale of ["pt", "en"] as const) {
    const f = fixture()
    const read = (input: directory.DirectoryInput) => context === "GAME"
      ? f.service.getGameCareerLeagueCatalog(input, locale) : f.service.getLeagueCatalog({ ...input, membershipContext: context })
    const first = await read({ page: 1 }), second = await read({ page: 2 }), empty = await read({ page: 3 })
    assert.equal(first.total, 34); assert.equal(first.totalPages, 2)
    assert.equal(first.leagues.length, 24); assert.equal(second.leagues.length, 10); assert.equal(empty.leagues.length, 0)
    assert.equal(new Set([...first.leagues, ...second.leagues].map(row => row.id)).size, 34)
    assert.equal((await read({ search: "Premier" })).total, 1)
    for (const search of ["Hellas", "Brasileir", "Resto do Mundo", "Rest of World", "Carabao"])
      assert.equal((await read({ search })).total, 0)
    assert(f.assetContexts.every(value => value === context))
    for (const query of f.queries) assert.deepEqual(plain(query.where.OR), eaDirectoryLeagueIdentityWhere(snapshot).OR)
  }
})

test("Real keeps its database labels, country, club counts and asset context, not native Game counts", async () => {
  const f = fixture({ realName: true })
  const real = await f.service.getLeagueCatalog({ membershipContext: "REAL", search: "Premier" })
  assert.equal(real.leagues[0].name, "Premier League Real")
  assert.equal(real.leagues[0]._count.clubs, 7)
  assert.equal(real.leagues[0].country, "verified-country")
  const game = await f.service.getGameCareerLeagueCatalog({ search: "Premier" }, "en")
  assert.equal(game.leagues[0].name, "Premier League")
  assert.equal(game.leagues[0]._count.clubs, 20)
  assert.deepEqual(f.assetContexts, ["REAL", "GAME"])
})

test("a rebound local identity is not adopted, and an unaudited selection cannot expose stored leagues", async () => {
  const f = fixture({ rebound: true })
  assert.equal((await f.service.getGameCareerLeagueCatalog({}, "pt")).total, 33)
  assert.equal((await f.service.getLeagueCatalog({ membershipContext: "REAL" })).total, 33)
  const missing = fixture({ snapshot: null })
  assert.equal((await missing.service.getGameCareerLeagueCatalog({}, "pt")).total, 0)
  assert.equal((await missing.service.getLeagueCatalog({ membershipContext: "REAL" })).total, 0)
})
