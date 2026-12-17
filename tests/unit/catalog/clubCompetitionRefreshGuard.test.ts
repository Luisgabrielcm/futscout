import assert from "node:assert/strict"
import test from "node:test"
import type { PoolClient } from "pg"
import { assertIndependentCompetitionRefresh } from "../../../services/clubCompetitionRefreshGuard"

test("a refresh with active dependent editions stops instead of making cups disappear", async () => {
  const rows = [{ clubId: "club", season: 2026, publicationId: "crsp-current" }]
  const db = { query: async (sql: string, args: unknown[]) => {
    assert.match(sql, /FOR SHARE OF c,p/)
    assert.deepEqual(args, ["cp-current"])
    return { rowCount: 1, rows }
  } } as unknown as PoolClient
  await assert.rejects(assertIndependentCompetitionRefresh(db, "cp-current"), (e: Error & { dependents?: unknown }) => {
    assert.equal(e.message, "COMPETITION_DEPENDENT_PUBLICATIONS_REQUIRE_ATOMIC_REBASE")
    assert.deepEqual(e.dependents, rows)
    return true
  })
})

test("an independent league can refresh; a query error is never absence of dependents", async () => {
  const empty = { query: async () => ({ rowCount: 0, rows: [] }) } as unknown as PoolClient
  await assertIndependentCompetitionRefresh(empty, "cp-current")
  const broken = { query: async () => { throw Object.assign(Error("Query read timeout"), { code: "57014" }) } } as unknown as PoolClient
  await assert.rejects(assertIndependentCompetitionRefresh(broken, "cp-current"), /Query read timeout/)
})
