import assert from "node:assert/strict"
import { test } from "node:test"
import { potentialPageSql, potentialWhere } from "../../../lib/futscoutPotential/catalog"
import { readCatalogueQuery } from "../../../lib/prismaReadOnly"
import * as params from "../../../lib/playerCatalogParams"
import * as order from "../../../lib/playerCatalogOrder"
import * as mapper from "../../../mappers/mapDatabasePlayer"
import { readFutscoutPotential } from "../../../lib/futscoutPotential/read"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { catalogPlayer } from "../../fixtures/catalogPlayer"

test("SQL orders native Career potential, null last and stable ties before pagination", () => {
  for (const sort of ["potential-asc", "potential-desc"] as const) {
    const q = potentialPageSql({ sort, minPotential: 88, maxPotential: 96, page: 2, pageSize: 10 })
    assert.match(q.sql, /COALESCE\(nativep\.potential,p\.potential\)/)
    assert.match(q.sql, new RegExp(`ORDER BY score ${sort.endsWith("asc") ? "ASC" : "DESC"} NULLS LAST`))
    assert.match(q.sql, /"officialOverall" DESC,name ASC,id ASC\s+LIMIT \? OFFSET \?/)
    assert.deepEqual(q.values.slice(-4), [88, 96, 10, 10])
    assert.doesNotMatch(q.sql, /potentialRaw|potentialRounded|modelVersion/)
  }
})
test("filter applies exact native bounds and retains persisted potential when no native row exists", () => {
  const w = potentialWhere(91, 93)
  assert.deepEqual(w.OR?.[1].AND instanceof Array && w.OR[1].AND[1], { potential: { gte: 91, lte: 93 } })
  assert.equal(readFutscoutPotential({ potential: 99, currentFutscoutPotential: null }).potential, 99)
  for (const [ovr, raw] of [[88, 86.57], [89, 91.5], [89, 91.499]]) {
    assert.equal(readFutscoutPotential({ potential: 1, currentFutscoutPotential: { estimate: {
      modelVersion: "potential-model-e-v1", status: "EXPERIMENTAL", inputOverall: ovr, potentialRaw: raw,
    } } }).potential, 1)
  }
})
test("ranking composes all other catalog filters safely", () => {
  const q = potentialPageSql({ search: "a%'", position: "MC", league: "test", minOverall: 80, maxValue: 1000,
    minPace: 70, playStyle: "rapid", playStyleLevel: "plus" }, { clubId: "club", nationalities: ["Spain"] }, new Date("2000-01-01"))
  assert.doesNotMatch(q.sql, /a%'|Spain|rapid/)
  for (const field of ["clubId", "nationality", "secondaryPositions", "dateOfBirth", "PlayerEconomicCurrent", "PlayerPlayStyle"]) assert.ok(q.sql.includes(field))
  assert.ok(q.values.includes("% a%"), "normalized tokens remain bound parameters, never SQL fragments")
})
test("service recovers a membership read before loading the bounded page without N+1", async () => {
  let lists = 0, ranks = 0, memberships = 0
  const rows = [catalogPlayer({ id: "b" }), catalogPlayer({ id: "a" })]
  const service = loadCatalogModule<typeof import("../../../services/playerService")>("services/playerService.ts", {
    "server-only": {}, "../lib/prisma": { prisma: {
      $queryRaw: async () => { ranks++; return [{ id: "a" }, { id: "b" }] },
      player: { count: async () => 100, findMany: async (args: { where: { id: { in: string[] } } }) => {
        lists++; assert.deepEqual(Array.from(args.where.id.in), ["a", "b"]); return rows
      } },
    } }, "../mappers/mapDatabasePlayer": mapper, "../lib/playerCatalogParams": params,
    "../lib/playerCatalogOrder": order,
    "../lib/jointTransferContexts": { jointReadConfiguration: () => ({ source: "DATABASE_INDEX" }) },
    "./jointTransferRead.server": { readJointTransferSelections: async () => {
      if (++memberships === 1) throw Object.assign(new Error("server conn crashed?"), {
        code: "P2039", meta: { driverAdapterError: { cause: { originalCode: "08P01", originalMessage: "server conn crashed?" } } },
      })
      return new Map()
    } },
    "./brandAssetReadService": { getBrandAssetsForEntities: async () => ({ clubs: new Map(), leagues: new Map() }) },
  })
  const page = await service.getPlayers({ sort: "potential-desc", page: 2, pageSize: 2 })
  assert.deepEqual(Array.from(page.players, p => p.id), ["a", "b"])
  assert.equal(page.total, 100); assert.equal(page.totalPages, 50)
  assert.equal(memberships, 2); assert.equal(lists, 1); assert.equal(ranks, 1)
})

test("page with total binds the page boundaries once and retains totals for empty pages", () => {
  const q = potentialPageSql({ sort: "overall-desc", page: 9, pageSize: 24 }, undefined, undefined, undefined, undefined, "pageWithTotal")
  assert.match(q.sql, /matched AS MATERIALIZED \(SELECT \* FROM candidates/)
  assert.match(q.sql, /SELECT count\(\*\)::int AS total FROM matched\) totals\s+LEFT JOIN page ON true/)
  assert.deepEqual(q.values.slice(-2), [24, 192])
  assert.equal((q.sql.match(/FROM "Player" p/g) ?? []).length, 1)
  assert.doesNotMatch(q.sql, /nativep/)
  const ranked = potentialPageSql({ sort: "potential-desc" }, undefined, undefined, undefined, undefined, "pageWithTotal")
  assert.match(ranked.sql, /COALESCE\(nativep\.potential,p\.potential\)/)
  const filtered = potentialPageSql({ sort: "value-desc", minPotential: 80 }, undefined, undefined, undefined, undefined, "pageWithTotal")
  assert.match(filtered.sql, /"potentialScore">=/)
})

test("catalogue reads retry a closed database connection only once", async () => {
  let attempts = 0
  const closed = Object.assign(new Error("closed connection"), { code: "P1017" })
  const rows = await readCatalogueQuery(async () => {
    if (++attempts === 1) throw closed
    return ["player"]
  })
  assert.deepEqual(rows, ["player"])
  assert.equal(attempts, 2)

  attempts = 0
  await assert.rejects(readCatalogueQuery(async () => { attempts++; throw closed }), error => error === closed)
  assert.equal(attempts, 2)

  attempts = 0
  const invalid = Object.assign(new Error("invalid SQL"), { code: "P2010", meta: { code: "42601" } })
  await assert.rejects(readCatalogueQuery(async () => { attempts++; throw invalid }), error => error === invalid)
  assert.equal(attempts, 1)
})

test("catalogue reads distinguish a pooler disconnect from other protocol errors", async () => {
  const poolerError = (originalMessage: string) => Object.assign(new Error(originalMessage), {
    code: "P2039", meta: { driverAdapterError: { cause: { originalCode: "08P01", originalMessage } } },
  })
  let attempts = 0
  await readCatalogueQuery(async () => {
    if (++attempts === 1) throw poolerError("server conn crashed?")
  })
  assert.equal(attempts, 2)

  attempts = 0
  const invalid = poolerError("invalid message format")
  await assert.rejects(readCatalogueQuery(async () => { attempts++; throw invalid }), error => error === invalid)
  assert.equal(attempts, 1)
})

test("catalogue reads retry a transaction acquisition timeout", async () => {
  let attempts = 0
  await readCatalogueQuery(async () => {
    if (++attempts === 1) throw Object.assign(new Error("Unable to start a transaction in the given time"), { code: "P2028" })
  })
  assert.equal(attempts, 2)
})

test("catalogue reads wait out the pooler's database recovery window once", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] })
  const recovering = Object.assign(new Error("the database system is in recovery mode"), { code: "P2039" })
  let attempts = 0
  const result = readCatalogueQuery(async () => {
    if (++attempts === 1) throw Object.assign(new Error("closed connection"), { code: "P1017" })
    throw recovering
  })
  const rejection = assert.rejects(result, error => error === recovering)
  await Promise.resolve()
  context.mock.timers.tick(601)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(attempts, 2)
  context.mock.timers.tick(16_001)
  await rejection
  assert.equal(attempts, 3)
})
