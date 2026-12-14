import test from "node:test"
import assert from "node:assert/strict"
import { performance } from "node:perf_hooks"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { canonicalJson } from "../../../lib/clubContexts"
import { jointHash, jointReadConfiguration, verifyJointReadIndex, extendJointReadIndex, jointReadIndexLimit, type JointReadIndex } from "../../../lib/jointTransferContexts"
import { assessRealGameProjection, realGamePolicyHash } from "../../../lib/realGameProjection"
import { projectionFixture } from "../../fixtures/realGameProjection"
import { city, benfica } from "../../fixtures/jointTransfer"
import { realOnlyTransferDecision } from "../../../lib/transferReadScope"
import * as scopeIds from "../../../lib/jointReadIds"
import { encodeJointReadIds } from "../../../lib/jointReadIds"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { jointCatalogFilter } from "../../../lib/jointTransferCatalog"
import * as compactIndex from "../../../lib/jointReadIndexSql"

const date = "2026-11-17"
function fixture(count = 361, scopeFile?: typeof import("../../../services/jointReadScopeFile.server")) {
  const rows = Array.from({ length: count }, (_, i) => {
    const f = projectionFixture(String(800001 + i))
    if (i >= 34) {
      f.candidate.jointTransfer.real!.loan = null; f.candidate.jointTransfer.real!.parentClub = null
      f.movement.kind = "CURRENT_CLUB_CONFIRMED"; f.movement.evidenceHash = f.candidate.real!.evidenceHash
      f.eligibility.originClubId = null; f.eligibility.originAvailable = false
    }
    f.candidate.jointTransfer.futscoutProjection = assessRealGameProjection(f.candidate, f.eligibility, f.movement, date)
    const payload = f.candidate, contentHash = jointHash(payload), revisionId = `joint-transfer:${payload.eaPlayerId}:${contentHash}`
    return { eaPlayerId: payload.eaPlayerId, revisionId, version: 1, decisionReference: i < 10 ? "protected-ten" : `new-batch-${Math.floor((i - 10) / 100)}`,
      revision: { eaPlayerId: payload.eaPlayerId, payload, contentHash, rosterReferenceId: payload.game.snapshot.id,
        rosterReference: { id: payload.game.snapshot.id, contentHash: payload.game.snapshot.contentHash, metadata: structuredClone(payload.game.snapshot) } } }
  })
  const index: JointReadIndex = { version: 2, policyHash: realGamePolicyHash, entries: rows.map(r => ({ eaId: r.eaPlayerId,
    revisionId: r.revisionId, selectionVersion: r.version, decisionReference: r.decisionReference,
    payloadHash: r.revision.contentHash, snapshotId: r.revision.rosterReferenceId, snapshotHash: r.revision.rosterReference.contentHash })) }
  const env: Record<string, string | undefined> = { VERCEL_ENV: "preview", CLUB_CONTEXTS_PREVIEW_READ_ONLY: "1", JOINT_TRANSFER_READ_ENABLED: "1",
    JOINT_REAL_GAME_PROJECTION_READ_ENABLED: "1", JOINT_REAL_GAME_POLICY_SHA256: realGamePolicyHash,
    JOINT_TRANSFER_READ_MANIFEST_SOURCE: "DATABASE_INDEX", JOINT_TRANSFER_READ_EA_IDS: index.entries.map(e => e.eaId).join(","),
    JOINT_TRANSFER_READ_MANIFEST_SHA256: jointHash(index) }
  const queries: { kind: string; ids: string[]; bytes: number; query: unknown }[] = []
  let afterHeaders: (() => void) | undefined
  const clubRows = [city, benfica].map(c => ({ ...c, externalId: c.eaId }))
  const db = { playerClubContextSelection: { findMany: async (query: { where: { eaPlayerId: { in: string[] } }; select?: unknown }) => {
    const selected = rows.filter(r => query.where.eaPlayerId.in.includes(r.eaPlayerId))
    const result = query.select ? selected.map(r => ({ eaPlayerId: r.eaPlayerId, revisionId: r.revisionId, version: r.version,
      decisionReference: r.decisionReference, revision: { eaPlayerId: r.revision.eaPlayerId, contentHash: r.revision.contentHash,
        rosterReferenceId: r.revision.rosterReferenceId, rosterReference: { id: r.revision.rosterReference.id, contentHash: r.revision.rosterReference.contentHash } } })) : structuredClone(selected)
    queries.push({ kind: query.select ? "headers" : "payloads", ids: query.where.eaPlayerId.in, query, bytes: Buffer.byteLength(JSON.stringify(result)) })
    if (query.select) afterHeaders?.()
    return result
  } }, club: { findMany: async (query: unknown) => { queries.push({ kind: "clubs", ids: [], query, bytes: 0 }); return clubRows } } }
  const reader = loadCatalogModule<typeof import("../../../services/jointTransferRead.server")>("services/jointTransferRead.server.ts", {
    "server-only": {}, "../lib/prisma": { prisma: db }, "../lib/clubContexts": { canonicalJson },
    "./jointReadScopeFile.server": scopeFile,
    "../lib/jointReadIndexSql": compactIndex,
  })
  return { rows, index, env, queries, clubRows, reader, setAfterHeaders: (fn: () => void) => { afterHeaders = fn },
    db: db as unknown as NonNullable<Parameters<typeof reader.readJointTransferSelections>[1]> }
}

test("compact index authenticates unrequested pins on every cached point read, without a legacy fallback", async () => {
  const f = fixture(5), requested = [f.rows[0].eaPlayerId]
  let rawReads = 0
  Object.assign(f.db, { $queryRaw: async (sql: { values: unknown[] }) => {
    rawReads++
    assert.deepEqual(sql.values[0], f.index.entries.map(e => e.eaId))
    assert.deepEqual(sql.values.at(-1), requested)
    const index: JointReadIndex = { ...f.index, entries: f.rows.map(r => ({ eaId: r.eaPlayerId,
      selectionVersion: r.version, revisionId: r.revisionId, decisionReference: r.decisionReference,
      payloadHash: r.revision.contentHash, snapshotId: r.revision.rosterReferenceId, snapshotHash: r.revision.rosterReference.contentHash })) }
    return [{ root: jointHash(index), total: 5, distinctIds: 5, invalid: 0,
      headers: index.entries.filter(e => requested.includes(e.eaId)) }]
  } })
  assert.equal((await f.reader.readJointTransferSelections(requested, f.db, f.env, date)).size, 1)
  assert.equal((await f.reader.readJointTransferSelections(requested, f.db, f.env, date)).size, 1)
  assert.equal(rawReads, 2)
  assert.deepEqual(f.queries.map(q => q.kind), ["payloads", "clubs", "clubs"])
  f.rows[4].version++
  await assert.rejects(f.reader.readJointTransferSelections(requested, f.db, f.env, date), /APPROVED_INDEX_CHANGED/)
  assert.equal(rawReads, 3)
  assert.deepEqual(f.queries.map(q => q.kind), ["payloads", "clubs", "clubs"])
})

test("compact replies reject missing, duplicate, invalid and unknown pins before payloads", async () => {
  const f = fixture(2), ids = f.index.entries.map(e => e.eaId), root = jointHash(f.index)
  const reply = { root, total: 2, distinctIds: 2, invalid: 0, headers: f.index.entries.slice(0, 1) }
  assert.equal(compactIndex.verifyCompactJointIndex([reply], ids, ids.slice(0, 1), root).size, 1)
  for (const rows of [[], [reply, reply], [{ ...reply, total: 1 }], [{ ...reply, distinctIds: 1 }],
    [{ ...reply, invalid: 1 }], [{ ...reply, root: "0".repeat(64) }], [{ ...reply, headers: [] }],
    [{ ...reply, headers: [reply.headers[0], reply.headers[0]] }],
    [{ ...reply, headers: [f.index.entries[1]] }]])
    assert.throws(() => compactIndex.verifyCompactJointIndex(rows, ids, ids.slice(0, 1), root), /APPROVED_INDEX/)
  Object.assign(f.db, { $queryRaw: async () => [{ ...reply, invalid: 1 }] })
  await assert.rejects(f.reader.readJointTransferSelections(ids.slice(0, 1), f.db, f.env, date), /APPROVED_INDEX_SELECTIONS_CHANGED/)
  assert.equal(f.queries.length, 0)
  for (const [scope, requested] of [[[], ids], [[ids[0], ids[0]], [ids[0]]], [ids, ["999"]], [ids, []]])
    assert.throws(() => compactIndex.compactJointIndexSql(scope, requested), /APPROVED_INDEX_SCOPE_CHANGED/)
})

test("compact authentication never replaces payload, snapshot or live-club identity validation", async () => {
  for (const damage of ["version", "body", "snapshot", "club", "missing"] as const) {
    const f = fixture(2), id = f.rows[0].eaPlayerId
    Object.assign(f.db, { $queryRaw: async () => {
      const response = [{ root: jointHash(f.index), total: 2, distinctIds: 2, invalid: 0,
        headers: f.index.entries.slice(0, 1) }]
      if (damage === "version") f.rows[0].version++
      if (damage === "body") f.rows[0].revision.contentHash = "0".repeat(64)
      if (damage === "snapshot") f.rows[0].revision.rosterReference.contentHash = "0".repeat(64)
      if (damage === "club") f.clubRows[0].externalId = "999999"
      if (damage === "missing") f.rows.splice(0, 1)
      return response
    } })
    await assert.rejects(f.reader.readJointTransferSelections([id], f.db, f.env, date), /JOINT_/)
  }
})

test("server scope file authenticates exact ordered IDs and existing DB pins before reading bodies", async () => {
  const ids = ["800001", "800002"], contents = Buffer.from(ids.join(","))
  const digest = createHash("sha256").update(contents).digest("hex")
  let reads = 0
  const file = loadCatalogModule<typeof import("../../../services/jointReadScopeFile.server")>("services/jointReadScopeFile.server.ts", {
    "server-only": {}, "node:crypto": { createHash }, "node:path": { join }, "../lib/jointReadIds": scopeIds,
    "node:fs": { readFileSync: (path: string) => {
      reads++
      assert.equal(path, join("server-root", "private", "joint-reader-scope", digest + ".ids"))
      return contents
    } },
  }, { process: { cwd: () => "server-root" } })
  const f = fixture(2, file)
  f.env.JOINT_TRANSFER_READ_EA_IDS = "file:v1:" + digest
  assert.deepEqual([...(await f.reader.readJointTransferSelections([ids[0]], f.db, f.env, date)).keys()], [ids[0]])
  assert.equal((await f.reader.readJointTransferSelections(["999"], f.db, f.env, date)).size, 0)
  assert.equal(reads, 1)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
  f.rows[1].version++
  await assert.rejects(f.reader.readJointTransferSelections([ids[0]], f.db, f.env, date), /APPROVED_INDEX_CHANGED/)
  assert.throws(() => file.loadJointReadScopeFile("../outside"), /INVALID_SCOPE_FILE/)
  const damaged = loadCatalogModule<typeof file>("services/jointReadScopeFile.server.ts", {
    "server-only": {}, "node:crypto": { createHash }, "node:path": { join }, "../lib/jointReadIds": scopeIds,
    "node:fs": { readFileSync: () => Buffer.from("800001,800003") },
  }, { process: { cwd: () => "server-root" } })
  assert.throws(() => damaged.loadJointReadScopeFile(digest), /SCOPE_FILE_CHANGED/)
})

function transitionFixture() {
  const f = fixture(2)
  const paired = structuredClone(f.rows)
  for (const row of f.rows) {
    delete row.revision.payload.jointTransfer.futscoutProjection
    row.decisionReference = realOnlyTransferDecision("a".repeat(64))
    row.revision.contentHash = jointHash(row.revision.payload)
    row.revisionId = `before:${row.eaPlayerId}:${row.revision.contentHash}`
  }
  const before = structuredClone(f.rows), after = paired.map(row => ({ ...row,
    version: 2, revisionId: `after:${row.eaPlayerId}`, decisionReference: "approved-paired-transition" })),
    rollback = before.map(row => ({ ...structuredClone(row), version: 3 }))
  const index = (rows: typeof f.rows): JointReadIndex => ({ version: 2, policyHash: realGamePolicyHash,
    entries: rows.map(r => ({ eaId: r.eaPlayerId, revisionId: r.revisionId, selectionVersion: r.version,
      decisionReference: r.decisionReference, payloadHash: r.revision.contentHash,
      snapshotId: r.revision.rosterReferenceId, snapshotHash: r.revision.rosterReference.contentHash })) })
  const roots = { before: jointHash(index(before)), after: jointHash(index(after)), rollback: jointHash(index(rollback)) }
  f.env.JOINT_TRANSFER_READ_MANIFEST_SHA256 = roots.before
  f.env.JOINT_TRANSFER_READ_TRANSITION_ENABLED = "1"
  f.env.JOINT_TRANSFER_READ_TRANSITION_SHA256S = [roots.after, roots.rollback].join(",")
  const install = (rows: typeof f.rows) => f.rows.splice(0, f.rows.length, ...structuredClone(rows))
  return { ...f, before, after, rollback, roots, index, install }
}

test("authenticated transitions retain the existing fresh-header and race reconciliation path", async () => {
  const f = transitionFixture()
  Object.assign(f.db, { $queryRaw: async () => { throw Error("COMPACT_PATH_MUST_NOT_RUN_DURING_TRANSITION") } })
  assert.equal((await f.reader.readJointTransferSelections([f.rows[0].eaPlayerId], f.db, f.env, date)).size, 1)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
})

test("a transition requires exactly two distinct explicit additional roots in index mode", () => {
  const f = transitionFixture()
  assert(jointReadConfiguration(f.env))
  for (const patch of [
    { JOINT_TRANSFER_READ_TRANSITION_ENABLED: undefined },
    { JOINT_TRANSFER_READ_TRANSITION_ENABLED: "0" },
    { JOINT_TRANSFER_READ_TRANSITION_ENABLED: "true" },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: undefined },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: f.roots.after },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: `${f.roots.after},${f.roots.after}` },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: `${f.roots.before},${f.roots.after}` },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: `${f.roots.after},${"X".repeat(64)}` },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: `${f.roots.after}, ${f.roots.rollback}` },
    { JOINT_TRANSFER_READ_TRANSITION_SHA256S: `${f.roots.after},${f.roots.rollback},${"f".repeat(64)}` },
    { JOINT_TRANSFER_READ_MANIFEST_SOURCE: "DATABASE" },
    { JOINT_TRANSFER_READ_MANIFEST_SOURCE: undefined },
  ]) assert.equal(jointReadConfiguration({ ...f.env, ...patch }), null)
})

test("before, applied and rollback states use separate authenticated caches and preserve REAL and economics", async () => {
  const f = transitionFixture(), id = f.before[0].eaPlayerId
  const player = { club: "legacy", salary: 12, marketValue: 23, contract: "keep", potential: 87, manual: "keep" }
  for (const [step, rows] of [f.before, f.after, f.rollback, f.after].entries()) {
    f.install(rows)
    const start = f.queries.length, selected = (await f.reader.readJointTransferSelections([id], f.db, f.env, date)).get(id)!
    assert.equal(f.queries.length - start, step === 3 ? 2 : 3, "only the same authenticated root can reuse bodies")
    assert.deepEqual(selected.payload.real, f.before[0].revision.payload.real)
    assert.deepEqual(selected.payload.game, f.before[0].revision.payload.game)
    assert.equal(Boolean(selected.views.game), rows === f.after)
    const shown = f.reader.applyJointPlayerPresentation(player, selected)
    for (const k of ["salary", "marketValue", "contract", "potential", "manual"] as const) assert.equal(shown[k], player[k])
    assert.deepEqual(selected.payload.jointTransfer.game.nationalTeams, f.before[0].revision.payload.jointTransfer.game.nationalTeams)
  }
})

test("unknown roots and partial transitions fail before any payload query, including unrequested players", async () => {
  for (const mutate of [
    (f: ReturnType<typeof transitionFixture>) => { f.rows[1].version = 4 },
    (f: ReturnType<typeof transitionFixture>) => { f.rows[0] = structuredClone(f.after[0]) },
    (f: ReturnType<typeof transitionFixture>) => { f.rows[1].decisionReference = "unapproved" },
    (f: ReturnType<typeof transitionFixture>) => { f.env.JOINT_TRANSFER_READ_EA_IDS = f.rows.map(r => r.eaPlayerId).reverse().join(",") },
  ]) {
    const f = transitionFixture(); mutate(f)
    await assert.rejects(f.reader.readJointTransferSelections([f.rows[0].eaPlayerId], f.db, f.env, date), /INDEX_CHANGED/)
    assert.deepEqual(f.queries.map(q => q.kind), ["headers"])
  }
})

test("an atomic version switch between headers and bodies retries once against an approved root", async () => {
  const f = transitionFixture(), id = f.rows[0].eaPlayerId
  f.setAfterHeaders(() => f.install(f.after))
  const selected = (await f.reader.readJointTransferSelections([id], f.db, f.env, date)).get(id)!
  assert(selected.views.game); assert.equal(selected.views.real?.clubLabel, benfica.name)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "headers", "payloads", "clubs"])
})

test("a second version race fails closed without an unbounded retry loop", async () => {
  const f = transitionFixture(); let headers = 0
  f.setAfterHeaders(() => f.install(++headers === 1 ? f.after : f.rollback))
  await assert.rejects(f.reader.readJointTransferSelections([f.rows[0].eaPlayerId], f.db, f.env, date), /INDEX_SELECTIONS_CHANGED/)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "headers", "payloads"])
})

test("the retry cannot admit a root outside the approved set", async () => {
  const f = transitionFixture()
  f.setAfterHeaders(() => { f.install(f.after); f.rows[1].decisionReference = "unapproved" })
  await assert.rejects(f.reader.readJointTransferSelections([f.rows[0].eaPlayerId], f.db, f.env, date), /INDEX_CHANGED/)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "headers"])
})

test("payload tampering is never retried even under an approved transition root", async () => {
  const f = transitionFixture(); f.rows[0].revision.payload.real!.observedAt = "2026-11-15T00:00:00Z"
  await assert.rejects(f.reader.readJointTransferSelections([f.rows[0].eaPlayerId], f.db, f.env, date), /JOINT_|REAL_GAME_/)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads"])
})

test("ordinary single-root readers retain the original fail-closed race behavior", async () => {
  const f = transitionFixture()
  delete f.env.JOINT_TRANSFER_READ_TRANSITION_ENABLED; delete f.env.JOINT_TRANSFER_READ_TRANSITION_SHA256S
  f.setAfterHeaders(() => f.install(f.after))
  await assert.rejects(f.reader.readJointTransferSelections([f.rows[0].eaPlayerId], f.db, f.env, date), /INDEX_SELECTIONS_CHANGED/)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads"])
})

test("transition mode keeps a warm unchanged root at one header plus one club query", async () => {
  const f = transitionFixture(), id = f.rows[0].eaPlayerId
  await f.reader.readJointTransferSelections([id], f.db, f.env, date)
  const start = f.queries.length
  await f.reader.readJointTransferSelections([id], f.db, f.env, date)
  assert.deepEqual(f.queries.slice(start).map(q => q.kind), ["headers", "clubs"])
})

test("mixed authenticated index reads REAL independently and preserves GAME, controls and economic presentation", async () => {
  const f = fixture(2), row = f.rows[1]
  delete row.revision.payload.jointTransfer.futscoutProjection
  row.revision.payload.jointTransfer.game.club = { ...city, id: "historical-only-unavailable" }
  row.decisionReference = realOnlyTransferDecision("a".repeat(64))
  row.revision.contentHash = jointHash(row.revision.payload)
  Object.assign(f.index.entries[1], { decisionReference: row.decisionReference, payloadHash: row.revision.contentHash })
  f.env.JOINT_TRANSFER_READ_MANIFEST_SHA256 = jointHash(f.index)
  f.env.JOINT_TRANSFER_READ_EA_IDS = encodeJointReadIds(f.index.entries.map(e => e.eaId))
  const result = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  const realOnly = result.get(row.eaPlayerId)!, paired = result.get(f.rows[0].eaPlayerId)!
  assert.equal(realOnly.views.game, null); assert.equal(realOnly.views.real?.parentClub?.name, city.name)
  assert(paired.views.game); assert.equal(f.queries.length, 3)
  assert.doesNotMatch(JSON.stringify(f.queries.at(-1)?.query), /historical-only-unavailable/)
  const player = { club: { name: "legacy" }, salary: 10, marketValue: 20, contract: "keep", potential: 90, manual: "keep" }
  assert.equal(f.reader.applyJointPlayerPresentation(player, realOnly, "GAME"), player)
  const shown = f.reader.applyJointPlayerPresentation(player, realOnly, "REAL")
  for (const k of ["salary", "marketValue", "contract", "potential", "manual"] as const) assert.equal(shown[k], player[k])
  assert.equal(shown.club?.name, benfica.name)
  assert.equal((await f.reader.readJointTransferSelections(["999999"], f.db, f.env, date)).size, 0)
})

test("an index cannot label a projected GAME revision as REAL-only", async () => {
  const f = fixture(1), row = f.rows[0]
  row.decisionReference = realOnlyTransferDecision("a".repeat(64)); f.index.entries[0].decisionReference = row.decisionReference
  f.env.JOINT_TRANSFER_READ_MANIFEST_SHA256 = jointHash(f.index)
  await assert.rejects(f.reader.readJointTransferSelections(undefined, f.db, f.env, date), /PAIRED_READERS|REAL_ONLY_READ_SCOPE/)
})

test("projected GAME uses its brand while REAL, signed payload, snapshot and warm cache retain their own names", async () => {
  const f = fixture(1), row = f.rows[0], p = row.revision.payload
  const real = { ...benfica, eaId: "131681", name: "AC Milan" }
  p.real!.club = { eaId: real.eaId, name: real.name }
  p.jointTransfer.real!.club = real; p.jointTransfer.real!.loan = { ...p.jointTransfer.real!.loan!, playingClub: real }
  const projection = p.jointTransfer.futscoutProjection!
  p.jointTransfer.futscoutProjection = assessRealGameProjection(p, projection.eligibility, projection.movement, date)
  row.revision.contentHash = jointHash(p); f.index.entries[0].payloadHash = row.revision.contentHash
  f.env.JOINT_TRANSFER_READ_MANIFEST_SHA256 = jointHash(f.index)
  Object.assign(f.clubRows[1], { name: "Milano FC", eaId: "131681", externalId: "131681" })
  const before = jointHash(p), player = { club: { name: "legacy" }, salary: 123, contract: "unchanged" }
  const gameSearch = jointCatalogFilter([p], { search: "Milano", membershipContext: "GAME" }, undefined, new Set([p.eaPlayerId]))
  const realSearch = jointCatalogFilter([p], { search: "AC Milan", membershipContext: "REAL" })
  assert.match(JSON.stringify(gameSearch.where), new RegExp(p.eaPlayerId)); assert.match(JSON.stringify(realSearch.where), new RegExp(p.eaPlayerId))
  for (let i = 0; i < 2; i++) {
    const result = (await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)).get(row.eaPlayerId)!
    assert.equal(result.views.game?.clubLabel, "Milano FC")
    assert.equal(result.views.real?.clubLabel, "AC Milan")
    assert.equal(result.views.snapshotGame?.clubLabel, city.name)
    assert.equal(result.payload.jointTransfer.futscoutProjection!.membership!.club!.name, "AC Milan")
    const game = f.reader.applyJointPlayerPresentation(player, result, "GAME")
    assert.equal(game.club?.name, "Milano FC"); assert.equal(game.salary, 123); assert.equal(game.contract, "unchanged")
    assert.equal(f.reader.applyJointPlayerPresentation(player, result, "REAL").club?.name, "AC Milan")
  }
  assert.equal(jointHash(p), before)
})

test("351 additions retain the ten protected entries, mixed decisions and immutable root", () => {
  const f = fixture(), prior: JointReadIndex = { ...f.index, entries: f.index.entries.slice(0, 10) }
  const combined = extendJointReadIndex(prior, jointHash(prior), f.index.entries.slice(10))
  assert.deepEqual(combined, f.index); assert.deepEqual(combined.entries.slice(0, 10), prior.entries)
  assert.throws(() => extendJointReadIndex(prior, jointHash(prior), [{ ...prior.entries[0], selectionVersion: 2 }]), /PROTECTED_SELECTION/)
  assert.throws(() => extendJointReadIndex(prior, "f".repeat(64), []), /INDEX_CHANGED/)
  verifyJointReadIndex(combined, combined.entries.map(e => e.eaId), f.env.JOINT_TRANSFER_READ_MANIFEST_SHA256!)
})

test("bounded index configuration remains default-off and rejects ambiguous transport/IDs", () => {
  const f = fixture(2)
  assert(jointReadConfiguration(f.env)); assert.equal(jointReadConfiguration({}), null)
  for (const patch of [
    { JOINT_TRANSFER_READ_ENABLED: "0" }, { VERCEL_ENV: "production" }, { CLUB_CONTEXTS_PREVIEW_READ_ONLY: "0" },
    { JOINT_REAL_GAME_POLICY_SHA256: "f".repeat(64) }, { JOINT_TRANSFER_READ_MANIFEST: "{}" }, { JOINT_TRANSFER_READ_SELECTION_VERSION: "1" },
    { JOINT_TRANSFER_READ_EA_IDS: "800001,800001" }, { JOINT_TRANSFER_READ_EA_IDS: "800001, 800002" },
    { JOINT_TRANSFER_READ_EA_IDS: "0" }, { JOINT_TRANSFER_READ_EA_IDS: "1".repeat(6656) },
    { JOINT_TRANSFER_READ_EA_IDS: Array.from({ length: jointReadIndexLimit + 1 }, (_, i) => String(800001 + i)).join(",") },
  ]) assert.equal(jointReadConfiguration({ ...f.env, ...patch }), null)
  assert(jointReadConfiguration({ ...f.env, VERCEL_ENV: "production", JOINT_TRANSFER_READ_PRODUCTION_ENABLED: "1" }))
  verifyJointReadIndex({ ...f.index, entries: f.index.entries.map((e, i) => ({ ...e, selectionVersion: i + 1 })) },
    f.index.entries.map(e => e.eaId), jointHash({ ...f.index, entries: f.index.entries.map((e, i) => ({ ...e, selectionVersion: i + 1 })) }))
})

test("a profile verifies all 361 pins, fetches only its payload and batches clubs in three queries", async () => {
  const f = fixture(), baseline = jointHash(f.rows), start = performance.now()
  const result = await f.reader.readJointTransferSelections(["800011", "999999"], f.db, f.env, date)
  assert.deepEqual([...result.keys()], ["800011"])
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
  assert.equal(f.queries[0].ids.length, 361); assert.deepEqual(f.queries[1].ids, ["800011"])
  assert.doesNotMatch(JSON.stringify(f.queries[0].query), /"payload"/)
  const oldFullPayloadBytes = Buffer.byteLength(JSON.stringify(f.rows))
  assert(f.queries[0].bytes + f.queries[1].bytes < oldFullPayloadBytes / 4)
  assert.equal(jointHash(f.rows), baseline)
  assert(performance.now() - start < 5000, "bounded local reader CPU regression")
  const selected = result.get("800011")!, player = { club: "legacy", wage: 123, contract: "keep", potential: 88, marketValue: 456, manual: "keep" }
  const shown = f.reader.applyJointPlayerPresentation(player, selected)
  for (const k of ["wage", "contract", "potential", "marketValue", "manual"] as const) assert.equal(shown[k], player[k])
  assert.equal(selected.views.game?.parentClub?.name, city.name); assert.equal(selected.views.real?.parentClub?.name, city.name)
  assert.equal(selected.views.snapshotGame?.clubLabel, city.name); assert.equal(selected.views.snapshotGame?.loanBadge, null)
})

test("full catalog/filters load 351 plus ten in bounded bulk with no per-player query", async () => {
  const f = fixture(), result = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.equal(result.size, 361); assert.equal(f.queries.length, 3); assert.equal(f.queries[1].ids.length, 361)
  assert.equal([...result.values()].filter(s => s.payload.jointTransfer.real?.loan).length, 34)
  assert.equal([...result.values()].filter(s => s.payload.jointTransfer.movements[0].kind === "CURRENT_CLUB_CONFIRMED").length, 327)
  for (const s of result.values()) {
    assert.deepEqual(s.views.game?.nationalTeams, s.views.snapshotGame?.nationalTeams)
    assert.equal(s.views.game?.isOfficialSquadClaimed, false)
  }
})

test("disabled/outside IDs do not query; an unrequested protected pointer/version/decision change fails before payload reads", async () => {
  const f = fixture(2)
  await f.reader.readJointTransferSelections(["999999"], f.db, f.env, date)
  await f.reader.readJointTransferSelections(undefined, f.db, {}, date)
  assert.equal(f.queries.length, 0)
  for (const field of ["version", "decisionReference", "revisionId"] as const) {
    const g = fixture(2)
    if (field === "version") g.rows[0].version = 2; else g.rows[0][field] = "unapproved"
    await assert.rejects(g.reader.readJointTransferSelections(["800002"], g.db, g.env, date), /INDEX_CHANGED/)
    assert.equal(g.queries.length, 1)
  }
})

test("missing, duplicate, changed order, root and policy pins fail closed", async () => {
  for (const mutate of [
    (f: ReturnType<typeof fixture>) => { f.rows.pop() },
    (f: ReturnType<typeof fixture>) => { f.rows.push(structuredClone(f.rows[0])) },
    (f: ReturnType<typeof fixture>) => { f.env.JOINT_TRANSFER_READ_EA_IDS = "800002,800001" },
    (f: ReturnType<typeof fixture>) => { f.env.JOINT_TRANSFER_READ_MANIFEST_SHA256 = "f".repeat(64) },
    (f: ReturnType<typeof fixture>) => { f.rows[1].revision.rosterReference.contentHash = "f".repeat(64) },
  ]) {
    const f = fixture(2); mutate(f)
    await assert.rejects(f.reader.readJointTransferSelections(["800001"], f.db, f.env, date), /INDEX_/)
  }
})

test("selected payload/snapshot tampering and changes between metadata and payload queries are rejected", async () => {
  for (const mutate of [
    (f: ReturnType<typeof fixture>) => { f.rows[0].revision.payload.real!.observedAt = "2026-11-15T00:00:00Z" },
    (f: ReturnType<typeof fixture>) => { f.rows[0].revision.rosterReference.metadata.gameBuild = "changed" },
    (f: ReturnType<typeof fixture>) => { f.setAfterHeaders(() => { f.rows[0].version++ }) },
    (f: ReturnType<typeof fixture>) => { f.setAfterHeaders(() => { f.rows[0].decisionReference = "changed" }) },
    (f: ReturnType<typeof fixture>) => { f.setAfterHeaders(() => { f.rows[0].revision.contentHash = "f".repeat(64) }) },
  ]) {
    const f = fixture(2); mutate(f)
    await assert.rejects(f.reader.readJointTransferSelections(["800001"], f.db, f.env, date), /JOINT_|REAL_GAME_/)
  }
  const f = fixture(2); f.clubRows.length = 0
  await assert.rejects(f.reader.readJointTransferSelections(["800001"], f.db, f.env, date), /READ_CLUB_IDENTITY/)
})

test("warm index reads reuse immutable bodies but recheck all versions and club identity", async () => {
  const f = fixture(), first = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  f.queries.length = 0
  first.get("800001")!.payload.real!.observedAt = "caller mutation"
  first.get("800001")!.views.real!.clubLabel = "caller mutation"
  const warm = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "clubs"])
  assert.notEqual(warm.get("800001")!.payload.real!.observedAt, "caller mutation")
  assert.notEqual(warm.get("800001")!.views.real!.clubLabel, "caller mutation")
  warm.get("800001")!.payload.real!.observedAt = "warm caller mutation"
  warm.get("800001")!.views.real!.clubLabel = "warm caller mutation"
  const again = await f.reader.readJointTransferSelections(["800001"], f.db, f.env, date)
  assert.notEqual(again.get("800001")!.payload.real!.observedAt, "warm caller mutation")
  assert.notEqual(again.get("800001")!.views.real!.clubLabel, "warm caller mutation")
  f.rows[0].version++
  await assert.rejects(f.reader.readJointTransferSelections(["800002"], f.db, f.env, date), /INDEX_CHANGED/)
  f.rows[0].version--; f.clubRows[0].externalId = "changed"
  await assert.rejects(f.reader.readJointTransferSelections(["800002"], f.db, f.env, date), /READ_CLUB_IDENTITY/)
})

test("UTC-day changes revalidate bodies and failed reads never populate the cache", async () => {
  const f = fixture(2)
  await f.reader.readJointTransferSelections(["800001"], f.db, f.env, date)
  f.queries.length = 0
  await f.reader.readJointTransferSelections(["800001"], f.db, f.env, "2026-11-18")
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
  const g = fixture(2), original = g.rows[0].revision.payload.real!.observedAt
  g.rows[0].revision.payload.real!.observedAt = "tampered"
  await assert.rejects(g.reader.readJointTransferSelections(["800001"], g.db, g.env, date))
  g.rows[0].revision.payload.real!.observedAt = original; g.queries.length = 0
  await g.reader.readJointTransferSelections(["800001"], g.db, g.env, date)
  assert.equal(g.queries[1].kind, "payloads")
})

test("a different database client cannot reuse another client's cached approvals", async () => {
  const f = fixture(2)
  await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  const otherQueries: string[] = []
  const other = { playerClubContextSelection: { findMany: async () => { otherQueries.push("headers"); return [] } }, club: f.db.club }
  await assert.rejects(f.reader.readJointTransferSelections(["800001"], other as unknown as typeof f.db, f.env, date), /INDEX_SELECTIONS_CHANGED/)
  assert.deepEqual(otherQueries, ["headers"])
})

test("the next bounded cohort preserves all 939 published pins and remains bulk at the index boundary", async () => {
  const f = fixture(jointReadIndexLimit)
  const prior = { ...f.index, entries: f.index.entries.slice(0, 939) }
  const combined = extendJointReadIndex(prior, jointHash(prior), f.index.entries.slice(939))
  assert.deepEqual(combined.entries.slice(0, 939), prior.entries)
  assert(jointReadConfiguration(f.env))
  verifyJointReadIndex(combined, combined.entries.map(e => e.eaId), jointHash(combined))
  const all = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.equal(all.size, jointReadIndexLimit)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
  f.queries.length = 0
  const warm = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.equal(warm.size, jointReadIndexLimit)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "clubs"])
  f.rows[0].version++
  await assert.rejects(f.reader.readJointTransferSelections(["800999"], f.db, f.env, date), /INDEX_CHANGED/)
  assert.equal(jointReadConfiguration({ ...f.env, JOINT_TRANSFER_READ_EA_IDS:
    Array.from({ length: jointReadIndexLimit + 1 }, (_, i) => String(800001 + i)).join(",") }), null)
})

test("939 protected plus 620 researched pairs stay default-off and read in three bulk queries", async () => {
  const f = fixture(1559), prior = { ...f.index, entries: f.index.entries.slice(0, 939) }
  const original = jointHash(f.rows)
  const combined = extendJointReadIndex(prior, jointHash(prior), f.index.entries.slice(939))
  assert.deepEqual(combined.entries.slice(0, 939), prior.entries)
  const disabled = await f.reader.readJointTransferSelections(undefined, f.db, {}, date)
  assert.equal(disabled.size, 0); assert.equal(f.queries.length, 0)
  const all = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.equal(all.size, 1559)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
  assert.equal(f.queries[0].ids.length, 1559)
  assert.equal(jointHash(f.rows), original)
  verifyJointReadIndex(prior, prior.entries.map(e => e.eaId), jointHash(prior))
})


test("1414 additions preserve 1559 pins and load all 2973 pairs with bulk queries", async () => {
  const f = fixture(2973), prior = { ...f.index, entries: f.index.entries.slice(0, 1559) }
  const before = jointHash(f.rows)
  const combined = extendJointReadIndex(prior, jointHash(prior), f.index.entries.slice(1559))
  assert.deepEqual(combined.entries.slice(0, 1559), prior.entries)
  assert.equal((await f.reader.readJointTransferSelections(undefined, f.db, {}, date)).size, 0)
  assert.equal(f.queries.length, 0)
  const all = await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.equal(all.size, 2973)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "payloads", "clubs"])
  assert.equal(f.queries[0].ids.length, 2973)
  f.queries.length = 0
  await f.reader.readJointTransferSelections(undefined, f.db, f.env, date)
  assert.deepEqual(f.queries.map(q => q.kind), ["headers", "clubs"])
  assert.equal(jointHash(f.rows), before)
  f.rows[0].version++
  await assert.rejects(f.reader.readJointTransferSelections(["802973"], f.db, f.env, date), /INDEX_CHANGED/)
})
