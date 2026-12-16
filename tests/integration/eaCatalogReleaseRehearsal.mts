// Explicit local rehearsal. Accepts an artifact directory, never a database URL.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { Pool } from 'pg'
import { potentialPageSql } from '../../lib/futscoutPotential/catalog'
import { selectedEaCatalog, selectedEaPlayer } from '../../lib/selectedEaCatalog.server'
import { publishRedStarReceipt } from '../../services/redStarReceipt'
import { publishEaMaleBatch, rollbackEaMaleEntry, stageEaMaleBatch, type EaMaleCandidate, type EaMaleManifest } from '../../services/eaMaleImportBatches'
import type { SelectedEaRow } from '../../lib/selectedEaCatalog.server'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../app/generated/prisma/client'
import { prismaRosterPublicationStore } from '../../services/eaRosterPublicationStore'
import { fileRosterPublicationJournal } from '../../services/eaRosterPublicationJournal'
import { rollbackRosterSelection, type TrackingPublication } from '../../services/eaRosterPublication'
import { trackingHash } from '../../lib/eaRosterTracking'

const [directory, mode] = process.argv.slice(2)
if (!directory || mode && mode !== '--loopback' || process.argv.length > 4) throw Error('REHEARSAL_ARTIFACT_DIRECTORY_REQUIRED')
const artifact = path.resolve(directory, 'catalog.json')
const hash = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
const bytes = await readFile(artifact)
process.env.FUTSCOUT_EA_CATALOG_FILE = artifact
process.env.FUTSCOUT_EA_CATALOG_SHA256 = hash(bytes)
const catalogue = selectedEaCatalog()
assert(catalogue)
const players = Object.entries(catalogue.players)
const native = mode === '--loopback' ? new Pool({ host: '127.0.0.1', port: 55441, user: 'ea_catalog_rehearsal', database: 'fc27_test', max: 4 }) : null
const memory = native ? null : new PGlite()
await memory?.waitReady
const db = {
  query: async <T extends Record<string, unknown>,>(sql: string, values: unknown[] = []) =>
    native ? native.query<T>(sql, values) : memory!.query<T>(sql, values),
  exec: async (sql: string) => { if (native) await native.query(sql); else await memory!.exec(sql) }
}
try {
  if (native) {
    const target = (await native.query("SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS host,current_setting('data_directory') AS dir")).rows[0]
    assert.deepEqual([target.db, target.role, target.host], ['fc27_test', 'ea_catalog_rehearsal', '127.0.0.1'])
    assert.equal(path.resolve(target.dir), path.resolve(directory, 'isolated-pg/data'))
    const existing = await native.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")
    assert.equal(existing.rows[0].n, 0, 'A fresh dedicated database is required')
  }
  const started = performance.now()
  const migrations = (await readdir('prisma/migrations')).filter(name => /^\d/.test(name)).sort()
  for (const migration of migrations) await db.exec(await readFile(path.join('prisma/migrations', migration, 'migration.sql'), 'utf8'))
  await db.exec(`INSERT INTO "League" (id,slug,name,country,"updatedAt") VALUES ('local-league','local-league','Local test league','TEST',now());`)
  const clubs = [...new Map(players.flatMap(([, row]) => row.club ? [[row.club.eaId, row.club]] : [])).values()]
  await db.query(`INSERT INTO "Club" (id,"externalId",slug,name,"leagueId","updatedAt")
    SELECT x."eaId",x."eaId",'local-'||x."eaId",x.name,'local-league',now()
    FROM jsonb_to_recordset($1::jsonb) AS x("eaId" text,name text)`, [JSON.stringify(clubs)])
  await db.query(`INSERT INTO "Player" (id,"externalId",slug,name,"dateOfBirth",position,"officialOverall",potential,"clubId","updatedAt")
    SELECT x."playerId",x."eaId",'local-'||x."eaId",'Test '||x."eaId",x.birth::date,'MC',50,60,x.club,now()
    FROM jsonb_to_recordset($1::jsonb) AS x("playerId" text,"eaId" text,birth text,club text)`,
  [JSON.stringify(players.map(([eaId, row]) => ({ playerId: row.playerId, eaId, birth: row.birthDate, club: row.club?.eaId })))])
  // Without the selected artifact the historical population and legacy values stay intact.
  const legacyHash = async () => hash(JSON.stringify((await db.query('SELECT id,slug,"officialOverall",potential,"clubId" FROM "Player" ORDER BY id')).rows))
  const before = await legacyHash()
  const time: Record<string, number> = {}
  const query = async <T extends Record<string, unknown>,>(name: string, sql: ReturnType<typeof potentialPageSql>) => {
    const start = performance.now()
    const result = await db.query<T>(sql.text, sql.values)
    time[name] = Math.round(performance.now() - start)
    return result.rows
  }
  const active = players.filter(([, row]) => row.available)
  const historical = players.filter(([, row]) => !row.available)
  const count = await query<{ total: number }>('activeCount', potentialPageSql({}, undefined, undefined, undefined, undefined, true))
  assert.equal(count[0].total, active.length)
  const historicalCount = await query<{ total: number }>('historicalCount', potentialPageSql({ clubState: 'NOT_IN_SQUAD' }, undefined, undefined, undefined, undefined, true))
  assert.equal(historicalCount[0].total, historical.length)
  const minPotential = 80
  const matching = active.filter(([, row]) => (row.potential ?? 60) >= minPotential)
  const filtered = await query<{ total: number }>('potentialCount', potentialPageSql({ minPotential }, undefined, undefined, undefined, undefined, true))
  assert.equal(filtered[0].total, matching.length)
  const page = await query<{ id: string; score: number }>('potentialPage', potentialPageSql({ sort: 'potential-desc', minPotential, pageSize: 24 }))
  assert.equal(page.length, 24)
  assert(page.every((row, index) => row.score >= minPotential && (!index || row.score <= page[index - 1].score)))
  const overall = await query<{ id: string }>('overallPage', potentialPageSql({ sort: 'overall-desc', pageSize: 24 }))
  assert.deepEqual(overall, await query('idempotentRead', potentialPageSql({ sort: 'overall-desc', pageSize: 24 })))
  const clubId = clubs[0].eaId
  const club = await query<{ total: number }>('clubCount', potentialPageSql({}, { clubId }, undefined, undefined, undefined, true))
  assert.equal(club[0].total, active.filter(([, row]) => row.club?.eaId === clubId).length)
  const [eaId, historicalRow] = historical[0]
  assert.equal(selectedEaPlayer({ id: historicalRow.playerId, externalId: eaId, dateOfBirth: new Date(historicalRow.birthDate) })?.available, false)
  assert.equal(selectedEaPlayer({ id: 'wrong-id', externalId: eaId, dateOfBirth: new Date(historicalRow.birthDate) }), null)
  const [concurrentA, concurrentB] = await Promise.all([
    query<{ id: string }>('concurrentA', potentialPageSql({ pageSize: 10 })),
    query<{ id: string }>('concurrentB', potentialPageSql({ pageSize: 10 }))
  ])
  assert.deepEqual(concurrentA, concurrentB)
  let writerChecks = null
  if (native) {
    const candidates = JSON.parse(await readFile(path.join(directory, 'new-candidates.private.json'), 'utf8')) as {
      eaId: string; name: string; row: SelectedEaRow; corroboration: { hash: string } | null
    }[]
    const candidatesForWriter: EaMaleCandidate[] = []
    const sourceCandidates = candidates.filter(c => c.corroboration && c.row.club && c.row.position && c.row.overall !== null && c.row.potential !== null)
    const priorityManifestHash = trackingHash(sourceCandidates.map(c => c.corroboration!.hash))
    for (const c of sourceCandidates) {
      const body: Omit<EaMaleCandidate, 'contentHash'> = {
        eaPlayerId: c.eaId, name: c.name, dateOfBirth: c.row.birthDate, primaryPosition: c.row.position!,
        overall: c.row.overall!, potential: c.row.potential!, secondaryPositions: c.row.positions,
        club: { eaTeamId: c.row.club!.eaId }, sourceTeamLinks: [{ eaTeamId: c.row.club!.eaId, classification: 'MALE_CLUB' }],
        clubStatus: 'KNOWN_CLUB', attributes: c.row.attributes, priorityCategory: 'ACTIVE_CLUB', priorityEvidenceHash: priorityManifestHash,
        ...(c.row.position === 'GOL' ? { keeperAttributesOnly: true } : {}), issues: ['ISOLATED_REHEARSAL_ONLY']
      }
      candidatesForWriter.push({ ...body, contentHash: hash(JSON.stringify(body)) })
    }
    assert(candidatesForWriter.length > 0)
    const selectionHash = hash(candidatesForWriter.map(c => c.contentHash).join('\n'))
    const batchId = 'catalog-rehearsal-' + selectionHash.slice(0, 16)
    const manifest: EaMaleManifest = {
      priorityManifestHash, selectionHash, source: { commit: 'isolated-rehearsal', binarySha256: catalogue.sourceSha256, rosterDate: null, rightsForPublicUse: 'TEST_ONLY' },
      candidates: candidatesForWriter, batches: [{ id: batchId, status: 'PREPARED_NO_WRITE', clubStatus: 'KNOWN_CLUB',
        count: candidatesForWriter.length, eaPlayerIds: candidatesForWriter.map(c => c.eaPlayerId), batchHash: selectionHash, publicationAllowed: false }]
    }
    const countFor = async (visibility: string) => (await native.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM "Player" WHERE "externalId"=ANY($1::text[]) AND "eaImportVisibility"=$2',
      [manifest.batches[0].eaPlayerIds, visibility])).rows[0].n
    await native.query(`CREATE FUNCTION rehearsal_fail_stage() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'REHEARSAL_STAGE_FAILURE'; END $$;
      CREATE TRIGGER rehearsal_fail_stage BEFORE INSERT ON "EaMaleImportEntry" FOR EACH ROW EXECUTE FUNCTION rehearsal_fail_stage()`)
    await assert.rejects(() => stageEaMaleBatch(native, manifest, batchId), /REHEARSAL_STAGE_FAILURE/)
    assert.equal(await countFor('STAGED'), 0)
    await native.query('DROP TRIGGER rehearsal_fail_stage ON "EaMaleImportEntry"')
    assert.equal(await stageEaMaleBatch(native, manifest, batchId), 'STAGED')
    assert.equal(await stageEaMaleBatch(native, manifest, batchId), 'ALREADY_STAGED')
    assert.equal(await countFor('STAGED'), candidatesForWriter.length)
    const approval = { selectionHash, sourceBinarySha256: catalogue.sourceSha256, rightsForPublicUse: 'APPROVED' as const, undatedRosterAcknowledged: true as const }
    assert.equal(await publishEaMaleBatch(native, manifest, batchId, { kind: 'disposable' }, approval), 'PUBLISHED')
    assert.equal(await publishEaMaleBatch(native, manifest, batchId, { kind: 'disposable' }, approval), 'ALREADY_PUBLISHED')
    for (const item of candidatesForWriter) await rollbackEaMaleEntry(native, item.eaPlayerId)
    assert.equal(await countFor('PUBLIC'), 0)
    assert.equal(await countFor('ROLLED_BACK'), candidatesForWriter.length)

    const client = new PrismaClient({ adapter: new PrismaPg({ host: '127.0.0.1', port: 55441, user: 'ea_catalog_rehearsal', database: 'fc27_test' }) })
    try {
      const store = prismaRosterPublicationStore(client), scope = trackingHash(['isolated-catalog-scope', catalogue.snapshotId])
      const parent: Omit<TrackingPublication, 'id'> = { scopeKey: scope, parentId: null, snapshotId: catalogue.snapshotId,
        summary: { schemaVersion: 1, currentEdition: catalogue.edition, lastDetectedAt: new Date().toISOString(), lastSyncAt: null,
          status: 'ISOLATED_REHEARSAL', snapshotId: catalogue.snapshotId, observationId: catalogue.snapshotId, edition: catalogue.edition,
          kind: 'SQUADS', rosterVersion: catalogue.version, updatedAt: null, players: players.length, counts: { ACTIVE: active.length, HISTORICAL: historical.length },
          changedFields: {}, conflicts: [], writeEnabled: false, availabilityScope: 'SELECTED_ROSTER_ONLY', coverage: null },
        eaIds: [], decisionReference: 'LOCAL_REHEARSAL', ratingBatchHash: hash('baseline') }
      const record: TrackingPublication = { ...parent, id: trackingHash(parent) }
      await store.transaction(async tx => { await tx.insert(record); await tx.select(scope, null, record.id, 0) })
      const proposals = ['one', 'two'].map(tag => {
        const payload = { ...record, parentId: record.id, ratingBatchHash: hash(tag) }
        return { ...payload, id: trackingHash(payload) }
      })
      const concurrent = await Promise.allSettled(proposals.map(proposal => store.transaction(async tx => {
        await tx.insert(proposal)
        await tx.select(scope, record.id, proposal.id, 1)
        return proposal
      })))
      const winner = concurrent.filter(result => result.status === 'fulfilled')
      assert.equal(winner.length, 1)
      assert.equal((await store.readHead(scope))?.id, winner[0].value.id)
      const journal = fileRosterPublicationJournal(path.join(directory, 'isolated-pg', 'journal'))
      const rolledBack = await rollbackRosterSelection(store, scope, winner[0].value.id, record.id, 2, 'LOCAL_REHEARSAL_ROLLBACK', journal)
      assert.equal((await store.readHead(scope))?.id, rolledBack.receiptId)
      writerChecks = { staged: candidatesForWriter.length, promotedAndRolledBack: candidatesForWriter.length, forcedFailureAtomic: true, idempotent: true, concurrentSelectionWinners: 1 }
    } finally { await client.$disconnect() }
  }
  process.env.FUTSCOUT_EA_CATALOG_SHA256 = '0'.repeat(64)
  assert.throws(() => selectedEaCatalog(), /INTEGRITY/)
  delete process.env.FUTSCOUT_EA_CATALOG_FILE
  delete process.env.FUTSCOUT_EA_CATALOG_SHA256
  assert.equal(selectedEaCatalog(), null)
  const baselineAfter = hash(JSON.stringify((await db.query('SELECT id,slug,"officialOverall",potential,"clubId" FROM "Player" WHERE "eaImportVisibility"=\'PUBLIC\' ORDER BY id')).rows))
  assert.equal(baselineAfter, before)
  const report = { engine: native ? 'Isolated PostgreSQL loopback' : 'PGlite isolated in-memory PostgreSQL', version: catalogue.version, migrations: migrations.length, players: players.length,
    active: active.length, historical: historical.length, databaseBaselineIdenticalAfterRollback: true, queryMilliseconds: time, writerChecks,
    durationMilliseconds: Math.round(performance.now() - started), productionWrites: 0 }
  await publishRedStarReceipt(path.resolve(directory, 'rehearsal-receipt.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} finally { await native?.end(); await memory?.close() }
