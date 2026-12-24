// Explicit, stage-only CLI. Never loads .env, selects currents, retries or deploys.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../app/generated/prisma/client'
import { withPrismaReadOnly } from '../lib/prismaReadOnly'
import { economicFingerprint } from '../lib/economicData/value'
import { createFC27StageBatchWriter } from '../services/fc27EconomicBatchStage'
import { writeExclusiveDurable, publishRedStarReceipt } from '../services/redStarReceipt'
import type { EconomicAuthorization, EconomicWrite } from '../services/playerEconomicPersistence'

const digest = (v: string | Buffer) => createHash('sha256').update(v).digest('hex')
const read = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'))
async function main() {
  const [mode, directoryArg, receiptsArg, attestationFile, validationFile] = process.argv.slice(2)
  if (!['execute', 'reconcile'].includes(mode) || process.argv.length !== 7) throw Error('FC27_STAGE_EXPLICIT_ARGUMENTS_REQUIRED')
  const directory = fs.realpathSync(directoryArg), receipts = path.resolve(receiptsArg), artifact = read(directory + '/report.private.json')
  const validation = read(validationFile), attestation = read(attestationFile)
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (validation.sha !== sha || validation.status !== 'EXACT_CANDIDATE_VALIDATED' || validation.artifactHash !== artifact.artifactHash)
    throw Error('FC27_STAGE_EXACT_CANDIDATE_REQUIRED')
  if (execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()) throw Error('FC27_STAGE_CANDIDATE_DIRTY')
  for (const f of read(directory + '/manifest.private.json').files) {
    if (path.basename(f.file) !== f.file || digest(fs.readFileSync(directory + '/' + f.file)) !== f.sha256) throw Error('FC27_STAGE_MANIFEST_HASH_CHANGED')
  }
  const connection = process.env.FC27_OPERATION_CONNECTION
  delete process.env.FC27_OPERATION_CONNECTION
  if (!connection || attestation.databaseId !== 'rknsog8tmbl5u4xqbogxfux5' || digest(connection) !== attestation.directSha256)
    throw Error('FC27_STAGE_ATTESTED_PRODUCTION_REQUIRED')
  const plans: EconomicWrite[] = read(directory + '/stage-only-commands.private.json')
  if (plans.length !== artifact.preparedWrites || new Set(plans.map(p => p.requestId)).size !== plans.length ||
    plans.some(p => p.selectCurrent || p.state.metadata.evidenceRef !== artifact.artifactHash)) throw Error('FC27_STAGE_PLAN_BINDING_CHANGED')
  const grants: EconomicAuthorization[] = ['WAGE_WEEKLY', 'CONTRACT_UNTIL', 'RELEASE_CLAUSE'].map(field => ({
    provider: 'FC27_CAREER', context: 'EA_CAREER', field: field as EconomicAuthorization['field'], evidenceRef: 'fc27/' + artifact.artifactHash }))
  fs.mkdirSync(receipts, { recursive: true })
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: connection, connectionTimeoutMillis: 10000, max: 2 }) })
  const inspect = (batch: EconomicWrite[]) => withPrismaReadOnly(db, async tx => {
    const rows = await tx.playerEconomicObservation.findMany({ where: { requestId: { in: batch.map(p => p.requestId) } },
      include: { state: true } })
    const by = new Map(rows.map(r => [r.requestId, r]))
    if (!rows.length) return { status: 'BEFORE_NOT_FOUND', found: 0 }
    for (const p of batch) {
      const o = by.get(p.requestId)
      if (!o || o.playerId !== p.state.playerId || o.field !== p.state.field || o.state.contentHash !== economicFingerprint(p.state) ||
        o.observedAt.toISOString() !== p.observedAt || o.state.metadata === null) return { status: 'CONFLICT_OR_PARTIAL', found: rows.length }
    }
    return { status: 'INDEPENDENT_READ_CONFIRMED', found: rows.length }
  })
  try {
    const write = createFC27StageBatchWriter(db, grants)
    let confirmed = 0
    for (let offset = 0; offset < plans.length; offset += 300) {
      const batch = plans.slice(offset, offset + 300), file = receipts + '/batch-' + String(offset / 300).padStart(4, '0') + '.json'
      if (fs.existsSync(file)) {
        const prior = read(file), found = await inspect(batch)
        if (mode === 'reconcile') { console.log(JSON.stringify({ batch: offset / 300, recorded: prior.status, ...found, writes: 0 })); continue }
        if (prior.status !== 'COMMITTED_INDEPENDENT_READ_CONFIRMED' || found.status !== 'INDEPENDENT_READ_CONFIRMED')
          throw Error('FC27_STAGE_RECONCILIATION_REQUIRED_NO_REPLAY')
        confirmed += batch.length; continue
      }
      if (mode === 'reconcile') continue
      const intent = { status: 'INTENT_DURABLE', sha, artifactHash: artifact.artifactHash, offset, size: batch.length,
        commandHash: digest(JSON.stringify(batch)), requestIds: batch.map(p => p.requestId), at: new Date().toISOString() }
      await writeExclusiveDurable(file, JSON.stringify(intent, null, 2))
      let committed = false
      try {
        const result = await write(batch); committed = true
        const found = await inspect(batch)
        if (found.status !== 'INDEPENDENT_READ_CONFIRMED') throw Error('FC27_STAGE_CONFIRMATION_FAILED')
        await publishRedStarReceipt(file, JSON.stringify({ ...intent, status: 'COMMITTED_INDEPENDENT_READ_CONFIRMED', result, confirmation: found }, null, 2))
      } catch (error) {
        let reconciliation: unknown = { status: 'UNAVAILABLE' }
        try { reconciliation = await inspect(batch) } catch { /* Preserve durable intent, never repeat the write. */ }
        console.log(JSON.stringify({ status: committed ? 'CONFIRMATION_FAILED_STOPPED' : 'INDETERMINATE_OR_FAILED_STOPPED', batch: offset / 300,
          reconciliation, errorCode: (error as { code?: string }).code, automaticRetry: false }))
        throw Error('FC27_STAGE_STOPPED_RECONCILE_ONLY')
      }
      confirmed += batch.length
      if (offset % 3000 === 0 || confirmed === plans.length) console.log(JSON.stringify({ confirmedFields: confirmed, total: plans.length }))
    }
    if (mode === 'execute') {
      const final = { status: 'ALL_STAGED_INDEPENDENT_READ_CONFIRMED', sha, artifactHash: artifact.artifactHash,
        confirmedFields: confirmed, transactions: Math.ceil(plans.length / 300), selectedCurrents: 0, marketValueWrites: 0, at: new Date().toISOString() }
      await publishRedStarReceipt(receipts + '/final.json', JSON.stringify(final, null, 2)); console.log(JSON.stringify(final))
    }
  } finally { await db.$disconnect() }
}
void main().catch(error => { console.error(/^(FC27|ECONOMIC)_[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'FC27_STAGE_FAILED_NO_AUTOMATIC_RETRY'); process.exitCode = 1 })
