import "server-only"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { PrismaClient, type Prisma } from "../app/generated/prisma/client"
import { PrismaPg } from "@prisma/adapter-pg"
import { jointHash, verifyJointReadIndex, type JointReadIndex, type JointTransferPayload } from "../lib/jointTransferContexts"
import { realGamePolicyHash } from "../lib/realGameProjection"
import { loadJointReadScopeFile } from "./jointReadScopeFile.server"
import { loadJointTransitionRoots } from "./jointTransitionRootsFile.server"
import { commitJointTransfers, prepareJointTransferCommit, rollbackJointTransfers, type JointReceipt } from "./jointTransferPersistence"

type Actor = { eaId: string; clubId: string | null; updatedAt: string }
type Item = { eaId: string; payload: JointTransferPayload; contentHash: string; decision: string;
  previous: {revisionId: string; version: number; decisionReference: string}; expectedLegacyClubId: string | null }
type Batch = { number: number; before: string; after: string; reversal: string; items: Item[] }
type Manifest = { version: 1 | 2; snapshotHash: string; scopeHash: string; transitionHash: string; baseline: string;
  totalPointers: number; outsideHash: string; batches: { number: number; fileHash: string; before: string; after: string; reversal: string }[] }
const fingerprintFor = { preview: "547f0fe030b0", production: "8ac050b70b8b" }
let client: PrismaClient | undefined
const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex")
function file<T>(hash: string, suffix: string): T {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error("JOB_FILE_PIN_INVALID")
  const bytes = readFileSync(join(process.cwd(), "private", "official1199-import", hash + suffix))
  if (bytes.length > 4500000 || digest(bytes) !== hash) throw Error("JOB_FILE_CHANGED")
  return JSON.parse(bytes.toString("utf8")) as T
}
function setup(number: number) {
  const manifest = file<Manifest>(process.env.FUTSCOUT_1199_JOB_PLAN_SHA256 ?? "", ".manifest.json")
  const pinned = manifest.batches.find(batch => batch.number === number)
  const fields = manifest.version === 2
  if (![1, 2].includes(manifest.version) || !pinned || manifest.batches.length !== (fields ? 16 : 159) ||
      manifest.snapshotHash !== "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864") throw Error("JOB_SCOPE_INVALID")
  const batch = file<Batch>(pinned.fileHash, ".batch.json")
  if (batch.number !== number || batch.before !== pinned.before || batch.after !== pinned.after || batch.reversal !== pinned.reversal ||
      !batch.items.length || batch.items.length > 100 || new Set(batch.items.map(item => item.eaId)).size !== batch.items.length ||
      batch.items.some(item => item.eaId === "209331" || item.eaId === "231747" || item.payload.eaPlayerId !== item.eaId ||
        jointHash(item.payload) !== item.contentHash || (fields
          ? ["74699", "210843", "227659", "231801", "261128"].includes(item.eaId) || item.payload.gameShirtEvidence1199?.snapshotHash !== manifest.snapshotHash
          : item.payload.gameClubSnapshot?.snapshot.contentHash !== manifest.snapshotHash)))
    throw Error("JOB_BATCH_CHANGED")
  const ids = loadJointReadScopeFile(manifest.scopeHash)
  const roots = loadJointTransitionRoots(manifest.transitionHash, ids, manifest.baseline)
  if (![batch.before, batch.after, batch.reversal].every(root => roots.includes(root))) throw Error("JOB_ROOT_NOT_APPROVED")
  const target = process.env.VERCEL_ENV
  if (target !== "preview" && target !== "production") throw Error("JOB_TARGET_INVALID")
  const schema = target === "preview" ? "squad1199_release_20261211" : "public"
  if (target === "preview" && process.env.FUTSCOUT_PREVIEW_SCHEMA !== schema ||
      target === "production" && process.env.FUTSCOUT_PREVIEW_SCHEMA) throw Error("JOB_SCHEMA_INVALID")
  const url = process.env.FUTSCOUT_ADMIN_DATABASE_URL
  if (!url) throw Error("JOB_CONNECTION_UNAVAILABLE")
  client ??= new PrismaClient({ adapter: new PrismaPg({ connectionString: url }, { schema }) })
  return { manifest, batch, ids, roots, target, schema, client, fields }
}
async function state(tx: Prisma.TransactionClient, config: ReturnType<typeof setup>) {
  const [identity] = await tx.$queryRawUnsafe<{cluster: string; db: string; oid: string}[]>(
    "SELECT (pg_control_system()).system_identifier::text cluster,current_database() db,(SELECT oid::text FROM pg_database WHERE datname=current_database()) oid")
  if (digest([identity.cluster, identity.oid, identity.db].join(":")).slice(0, 12) !== (config.target === "preview" ? fingerprintFor.preview : fingerprintFor.production))
    throw Error("JOB_DATABASE_IDENTITY_CHANGED")
  const rows = await tx.playerClubContextSelection.findMany({ select: {
    eaPlayerId: true, revisionId: true, version: true, decisionReference: true, player: { select: { eaImportVisibility: true } },
    revision: { select: { contentHash: true, rosterReferenceId: true, rosterReference: { select: { contentHash: true } } } },
  } })
  if (rows.length !== config.manifest.totalPointers) throw Error("JOB_POINTER_COUNT_CHANGED")
  const headers = rows.map(row => ({ eaId: row.eaPlayerId, selectionVersion: row.version, revisionId: row.revisionId,
    decisionReference: row.decisionReference, payloadHash: row.revision.contentHash,
    snapshotId: row.revision.rosterReferenceId, snapshotHash: row.revision.rosterReference.contentHash, visibility: row.player.eaImportVisibility }))
  const byId = new Map(headers.map(row => [row.eaId, row]))
  const entries = config.ids.map(id => {
    const row = byId.get(id)
    if (!row) throw Error("JOB_VISIBLE_SCOPE_CHANGED")
    const { visibility, ...entry } = row
    if (visibility !== "PUBLIC") throw Error("JOB_VISIBLE_SCOPE_CHANGED")
    return entry
  })
  const scope = new Set(config.ids)
  const outside = headers.filter(row => !scope.has(row.eaId)).sort((a, b) => a.eaId.localeCompare(b.eaId))
  if (jointHash(outside) !== config.manifest.outsideHash) throw Error("JOB_OUTSIDE_POINTER_CHANGED")
  const index: JointReadIndex = { version: 2, policyHash: realGamePolicyHash, entries }
  const root = jointHash(index)
  if (!config.roots.includes(root)) throw Error("JOB_UNAPPROVED_STATE")
  verifyJointReadIndex(index, config.ids, root)
  return { root, entries: entries.filter(row => config.batch.items.some(item => item.eaId === row.eaId)) }
}
function plans(batch: Batch, actors: Actor[], fields = false) {
  if (actors.length !== batch.items.length || new Set(actors.map(actor => actor.eaId)).size !== actors.length) throw Error("JOB_ACTOR_SCOPE_CHANGED")
  return batch.items.map(item => {
    const actor = actors.find(row => row.eaId === item.eaId)
    if (!actor || actor.clubId !== item.expectedLegacyClubId || !/^\d{4}-\d{2}-\d{2}T/.test(actor.updatedAt) ||
        !Number.isFinite(Date.parse(actor.updatedAt))) throw Error("JOB_PLAYER_BASELINE_CHANGED")
    return prepareJointTransferCommit([{ payload: item.payload, expectedSelection: item.previous,
      expectedLegacyClubId: actor.clubId, expectedPlayerUpdatedAt: actor.updatedAt }], item.decision, fields ? "SHIRT_FIELDS_1199" : undefined)
  })
}
function expectedReceipts(batch: Batch, prepared: ReturnType<typeof plans>): JointReceipt[] {
  return prepared.map((plan, index) => {
    const item = batch.items[index]
    return { batchHash: plan.batchHash, decisionReference: item.decision, entries: [{ eaId: item.eaId,
      previous: item.previous, applied: { revisionId: "joint-transfer:" + item.eaId + ":" + item.contentHash,
        version: item.previous.version + 1, decisionReference: item.decision }, contentHash: item.contentHash }] }
  })
}
export async function official1199Job(number: number, mode: "STATUS" | "EXECUTE" | "ROLLBACK", actors?: Actor[]) {
  const config = setup(number)
  const started = performance.now()
  if (mode === "STATUS") return config.client.$transaction(async tx => {
    await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY")
    const current = await state(tx, config)
    const players = await tx.player.findMany({ where: { externalId: { in: config.batch.items.map(item => item.eaId) } },
      select: { externalId: true, clubId: true, updatedAt: true } })
    const actors = players.map(player => ({ eaId: player.externalId!, clubId: player.clubId, updatedAt: player.updatedAt.toISOString() }))
    return { ...current, actors, receipts: expectedReceipts(config.batch, plans(config.batch, actors, config.fields)),
      batch: number, ms: Math.round(performance.now() - started) }
  }, { isolationLevel: "RepeatableRead", maxWait: 5000, timeout: 30000 })
  if (!actors) throw Error("JOB_ACTORS_REQUIRED")
  const prepared = plans(config.batch, actors, config.fields)
  const expected = expectedReceipts(config.batch, prepared)
  return config.client.$transaction(async tx => {
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout='20s'")
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout='4s'")
    await tx.$executeRawUnsafe('LOCK TABLE "' + config.schema + '"."PlayerClubContextSelection" IN SHARE ROW EXCLUSIVE MODE')
    const before = await state(tx, config)
    if (before.root !== (mode === "EXECUTE" ? config.batch.before : config.batch.after)) throw Error("JOB_STATE_REQUIRES_RECONCILIATION")
    const nested = { $transaction: async <T>(run: (client: Prisma.TransactionClient) => Promise<T>) => run(tx) }
    const receipts: JointReceipt[] = []
    if (mode === "EXECUTE") for (const plan of prepared) {
      receipts.push(await commitJointTransfers(nested, plan, { approvedBatchHash: plan.batchHash,
        target: config.target === "production" ? "PRODUCTION" : "DISPOSABLE", importer: config.fields ? "OFFICIAL_SQUADS_1199_FIELDS" : "OFFICIAL_SQUADS_1199" }))
    } else for (const receipt of expected.slice().reverse()) await rollbackJointTransfers(nested, receipt, jointHash(receipt))
    if (mode === "EXECUTE" && jointHash(receipts) !== jointHash(expected)) throw Error("JOB_RECEIPT_CHANGED")
    const after = await state(tx, config)
    if (after.root !== (mode === "EXECUTE" ? config.batch.after : config.batch.reversal)) throw Error("JOB_RESULT_ROOT_CHANGED")
    return { batch: number, mode, root: after.root, entries: after.entries,
      receipts: mode === "EXECUTE" ? receipts : expected, ms: Math.round(performance.now() - started) }
  }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 30000 })
}
