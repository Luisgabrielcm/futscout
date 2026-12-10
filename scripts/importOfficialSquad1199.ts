
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { createHash } from "node:crypto"
import type { PrismaClient, Prisma } from "../app/generated/prisma/client"
import { jointHash, jointTransferViews, verifyJointReadIndex, type JointTransferPayload, type JointReadIndex } from "../lib/jointTransferContexts"
import { realGamePolicyHash } from "../lib/realGameProjection"
import { gameClubSnapshotDecision, transferDecisionReadScope } from "../lib/transferReadScope"
import { gameTeamAssignment } from "../lib/eaGameTeamAssignments"
import { encodeJointReadIds } from "../lib/jointReadIds"
import { commitJointTransfers, prepareJointTransferCommit, rollbackJointTransfers, type JointReceipt } from "../services/jointTransferPersistence"
import { withPrismaReadOnly } from "../lib/prismaReadOnly"

const ids = ["209331", "231747"]
const squadHash = "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864"
const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex")
const asOf = "2026-12-10"
type Db = Pick<PrismaClient, "playerClubContextSelection" | "club" | "playerClubContextRevision" | "$queryRawUnsafe">
type Raw = { playerid: number; teamid: number; teamname?: string; leagueid?: number; position: number; jerseynumber: number }

function loadSquad(dir: string) {
  const read = (name: string) => fs.readFileSync(path.join(dir, name))
  assert.equal(digest(read("squads_20261123_1199_1.original.bin")), squadHash, "SQUAD_HASH_DIVERGENCE")
  const exported = read("parsed-tables.private.json")
  assert.equal(digest(exported), "4575bb3c8545d38daea6859557e8b315f1cf2e5037215642a3d03d237c54fd57", "EXPORT_HASH_DIVERGENCE")
  const receipt = JSON.parse(read("download-receipt.private.json").toString())
  assert.equal(String(receipt.version), "1199")
  assert.equal(receipt.sha256, squadHash)
  const tables = JSON.parse(exported.toString()) as { name: string; records: Raw[] }[]
  const table = (name: string) => {
    const match = tables.find(t => t.name === name)
    assert(match)
    return match.records
  }
  const leagues = new Map<number, number[]>()
  for (const row of table("leagueteamlinks")) leagues.set(row.teamid, [...(leagues.get(row.teamid) ?? []), row.leagueid!])
  const teams = new Map(table("teams").map(row => [row.teamid, row]))
  const links = table("teamplayerlinks")
  const snapshot = {
    id: "ea-fc27-pc64-main-1199:" + squadHash, gameVersion: "FC27", origin: "GAME_SQUAD_FILE" as const,
    sourceUrl: "https://eafc27.content.easports.com/fc/fclive/genxtitle/roster/pc64/squads_20261123_1199_1_n1701777458.bin",
    contentHash: squadHash, observedAt: String(receipt.at), effectiveAt: null, effectiveDateEvidence: null,
    platform: "PC64", gameBuild: null, rosterVersion: "1199", approvedForCareer: false,
  }
  const roster = (id: string) => {
    const rows = links.filter(t => String(t.playerid) === id)
    if (!rows.length) return undefined
    const national = rows.filter(t => leagues.get(t.teamid)?.length === 1 && leagues.get(t.teamid)?.[0] === 78)
    const club = rows.filter(t => leagues.get(t.teamid)?.length === 1 && ![78, 2255].includes(leagues.get(t.teamid)![0]))
    assert.equal(club.length, 1, "CLUB_LINK_AMBIGUOUS")
    assert.equal(national.length, 1, "NATIONAL_LINK_AMBIGUOUS")
    const name = teams.get(national[0].teamid)?.teamname
    assert(name, "NATIONAL_IDENTITY_MISSING")
    return { club: club[0], national: national[0], nationalTeams: [{ eaTeamId: String(national[0].teamid), name }] }
  }
  return { snapshot, roster }
}

async function rows(db: Db) {
  const result = await db.playerClubContextSelection.findMany({
    where: { eaPlayerId: { in: ids }, player: { eaImportVisibility: "PUBLIC" } },
    include: { revision: { include: { rosterReference: true } }, player: { select: { clubId: true, updatedAt: true } } },
    orderBy: { eaPlayerId: "asc" },
  })
  assert.deepEqual(result.map(r => r.eaPlayerId), ids)
  return result
}

async function index(db: Db) {
  const entries = (await rows(db)).map(r => ({ eaId: r.eaPlayerId, selectionVersion: r.version, revisionId: r.revisionId,
    decisionReference: r.decisionReference, payloadHash: r.revision.contentHash,
    snapshotId: r.revision.rosterReferenceId, snapshotHash: r.revision.rosterReference.contentHash }))
  const body: JointReadIndex = { version: 2, policyHash: realGamePolicyHash, entries }
  const root = jointHash(body)
  verifyJointReadIndex(body, ids, root)
  return { body, root, encodedIds: encodeJointReadIds(ids) }
}

async function plan(db: Db, squad: ReturnType<typeof loadSquad>) {
  const items = []
  for (const r of await rows(db)) {
    const native = squad.roster(r.eaPlayerId)
    assert(native)
    const previous = r.revision.payload as unknown as JointTransferPayload
    assert.equal(jointHash(previous), r.revision.contentHash)
    assert(!previous.gameClubSnapshot)
    const active = jointTransferViews(previous, asOf, transferDecisionReadScope(r.decisionReference).gameView)
    assert(active.real, "REAL_VIEW_REQUIRED")
    assert.equal(previous.jointTransfer.game.nationalCoverage, "KNOWN")
    assert.deepEqual(previous.jointTransfer.game.nationalTeams, native.nationalTeams, "NATIONAL_BASELINE_DIVERGENCE")
    const eaId = String(native.club.teamid)
    const c = await db.club.findUnique({ where: { externalId: eaId, eaImportVisibility: "PUBLIC" }, include: { league: true } })
    assert(c, "CLUB_IDENTITY_MISSING:" + eaId)
    const payload = structuredClone(previous)
    delete payload.jointTransfer.futscoutProjection
    payload.gameClubSnapshot = {
      version: 1, snapshot: squad.snapshot,
      evidenceHash: jointHash({ squadHash, eaId: r.eaPlayerId, rows: [native.club, native.national] }),
      nativeTeamIds: [eaId, ...native.nationalTeams.map(n => n.eaTeamId)], nativeClubTeamIds: [eaId],
      membership: { context: "GAME", state: "CLUB", club: { id: c.id, eaId, name: c.name, slug: c.slug,
        league: { id: c.league.id, name: c.league.name, slug: c.league.slug } }, parentClub: null, loan: null,
        nationalCoverage: "KNOWN", nationalTeams: native.nationalTeams },
      economicsZeroBefore: active.gameEconomicsZero ?? false,
    }
    const view = jointTransferViews(payload, asOf)
    assert.deepEqual(view.real, active.real)
    const positions: Record<number, string> = { 12: "MD", 18: "MEI", 25: "ATA" }
    for (const [context, link] of [["club", native.club], ["national", native.national]] as const) {
      const team = String(link.teamid)
      assert.deepEqual(gameTeamAssignment(view.game, context, team), { shirt: link.jerseynumber, position: positions[link.position] })
      assert.equal(gameTeamAssignment({ ...view.game!, eaId: "0" }, context, team), undefined)
      assert.equal(gameTeamAssignment({ ...view.game!, evidence: { ...view.game!.evidence!, snapshot: {
        ...view.game!.evidence!.snapshot!, version: "1200",
      } } }, context, team), undefined)
    }
    items.push({ payload, expectedSelection: { revisionId: r.revisionId, version: r.version, decisionReference: r.decisionReference },
      expectedLegacyClubId: r.player.clubId, expectedPlayerUpdatedAt: r.player.updatedAt.toISOString() })
  }
  const decision = gameClubSnapshotDecision(jointHash(items.map(i => i.payload.gameClubSnapshot!.evidenceHash)), "PAIRED_NATIVE")
  return prepareJointTransferCommit(items, decision)
}

async function receiptAt(db: PrismaClient, squad: ReturnType<typeof loadSquad>, output: string) {
  const initial = await plan(db, squad)
  const baseline = await index(db)
  const before = await db.playerClubContextRevision.count({ where: { eaPlayerId: { in: ids } } })
  const count = () => db.playerClubContextRevision.count({ where: { eaPlayerId: { in: ids } } })
  const auth = (approvedBatchHash: string) => ({ approvedBatchHash, target: "DISPOSABLE" as const })
  const injected = { $transaction: (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) => db.$transaction(tx =>
    fn(new Proxy(tx, { get(target, key, receiver) {
      if (key !== "playerClubContextSelection") return Reflect.get(target, key, receiver)
      const delegate = target.playerClubContextSelection
      return new Proxy(delegate, { get(current, method, proxied) {
        if (method !== "updateMany") return Reflect.get(current, method, proxied)
        return async (...args: Parameters<typeof delegate.updateMany>) => {
          await delegate.updateMany(...args)
          throw Error("PILOT_FAULT_AFTER_FIRST_SELECTION")
        }
      } })
    } })), { isolationLevel: "Serializable" }) } as Pick<PrismaClient, "$transaction">
  await assert.rejects(commitJointTransfers(injected, initial, auth(initial.batchHash)), /PILOT_FAULT_AFTER_FIRST_SELECTION/)
  assert.equal(await count(), before)
  assert.equal((await index(db)).root, baseline.root)
  let receipt: JointReceipt | undefined
  try {
    receipt = await commitJointTransfers(db, initial, auth(initial.batchHash))
    const active = await index(db)
    assert.equal(await count(), before + 2)
    assert.deepEqual(await commitJointTransfers(db, initial, auth(initial.batchHash)), receipt)
    assert.equal(await count(), before + 2)
    assert.equal((await index(db)).root, active.root)
    await rollbackJointTransfers(db, receipt, jointHash(receipt))
    const restored = await index(db)
    assert.deepEqual(restored.body.entries.map(r => r.revisionId), baseline.body.entries.map(r => r.revisionId))
    assert.deepEqual(restored.body.entries.map(r => r.selectionVersion), baseline.body.entries.map(r => r.selectionVersion + 2))
    await rollbackJointTransfers(db, receipt, jointHash(receipt))
    assert.equal((await index(db)).root, restored.root)
    receipt = undefined
    const again = await plan(db, squad)
    receipt = await commitJointTransfers(db, again, auth(again.batchHash))
    const final = await index(db)
    assert.equal(await count(), before + 2)
    assert.deepEqual(final.body.entries.map(r => r.revisionId), active.body.entries.map(r => r.revisionId))
    fs.writeFileSync(output, JSON.stringify({ squadHash, baseline, restored, active: final, receipt, rollbackReceiptHash: jointHash(receipt) }, null, 2), { flag: "wx" })
    console.log(JSON.stringify({ status: "PILOT_READY", revisions: 2, indexHash: final.root, replay: true, atomicFailure: true, rollback: true }))
  } catch (e) {
    if (receipt) {
      const now = await index(db)
      if (now.body.entries.every(x => receipt!.entries.some(r => x.eaId === r.eaId && x.revisionId === r.applied.revisionId)))
        await rollbackJointTransfers(db, receipt, jointHash(receipt))
    }
    throw e
  }
}

async function fingerprint(db: Db) {
  const [x] = await db.$queryRawUnsafe<{ cluster: string; db: string; oid: string }[]>(
    "SELECT (pg_control_system()).system_identifier::text AS cluster, current_database()::text AS db, oid::text FROM pg_database WHERE datname=current_database()")
  assert(x)
  return digest([x.cluster, x.oid, x.db].join(":")).slice(0, 12)
}

async function main() {
  const [mode, folder, output] = process.argv.slice(2)
  assert((mode === "preflight" || mode === "pilot" || mode === "rollback") && folder && output)
  const squad = mode === "rollback" ? undefined : loadSquad(path.resolve(folder))
  if (mode !== "rollback") assert(!fs.existsSync(output), "RECEIPT_EXISTS")
  const { prisma } = await import("../lib/prisma")
  try {
    if (mode === "preflight") {
      const report = await withPrismaReadOnly(prisma, async tx => {
        const batch = await plan(tx, squad!)
        return { fingerprint: await fingerprint(tx), current: await index(tx), batchHash: batch.batchHash, decision: batch.decisionReference,
          revisions: batch.items.map(i => ({ eaId: i.payload.eaPlayerId, previous: i.expectedSelection,
            next: "joint-transfer:" + i.payload.eaPlayerId + ":" + jointHash(i.payload), nextVersion: i.expectedSelection!.version + 1 })) }
      })
      fs.writeFileSync(output, JSON.stringify(report, null, 2), { flag: "wx" })
      console.log(JSON.stringify({ status: "READ_ONLY_PREFLIGHT", batchHash: report.batchHash }))
    } else {
      assert.equal(await fingerprint(prisma), "547f0fe030b0", "WRITE_REQUIRES_ISOLATED_PREVIEW_DATABASE")
      if (mode === "pilot") await receiptAt(prisma, squad!, output)
      else {
        const saved = JSON.parse(fs.readFileSync(output, "utf8"))
        assert.deepEqual(saved.receipt.entries.map((r: { eaId: string }) => r.eaId), ids)
        await rollbackJointTransfers(prisma, saved.receipt, saved.rollbackReceiptHash)
        console.log(JSON.stringify({ status: "ROLLED_BACK", indexHash: (await index(prisma)).root }))
      }
    }
  } finally { await prisma.$disconnect() }
}
main().catch(error => {
  console.error(error instanceof Error ? error.message.split("\n").at(-1) : "PILOT_FAILED")
  process.exitCode = 1
})
