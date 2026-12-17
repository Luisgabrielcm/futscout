import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir, realpath } from 'node:fs/promises'
import path from 'node:path'
import { Pool } from 'pg'
import { keeperRosterAttributes, outfieldRosterAttributes } from '../lib/eaRosterAttributeAdapter'
import { trackingHash, trackingScopeKey } from '../lib/eaRosterTracking'
import { nativeTable, nativeWeeklySnapshot, prepareWeeklyCatalog, type NativeInput, type NativeTable } from '../lib/eaWeeklyCatalog'
import { emptyLifecycle, stageLifecycleSnapshot } from '../services/catalogLifecycle'
import { publishEaMaleBatch, rollbackEaMaleEntry, stageEaMaleBatch, type EaMaleCandidate, type EaMaleManifest } from '../services/eaMaleImportBatches'
import { boundedOfficialRead, officialSquadReference } from '../services/eaWeeklyRosterWorker'
import { unwrapOfficialSquad } from './readOfficialSquad.mjs'

const baselineHash = '1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864'
const targetHash = '970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1'
const schemaHash = 'b41ea02452b29b3722aea0addd0cfb7c107a6e07'
const baselineLocation = 'fc/fclive/genxtitle/roster/pc64/squads_20261123_1199_1_n1701777458.bin'
const requiredTables = ['players', 'teams', 'leagues', 'teamplayerlinks', 'leagueteamlinks', 'playerloans', 'dcplayernames']
const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex')
let phase = 'manifest'
type ParsedRoster = {
  metadataComplete: boolean
  warnings: unknown[]
  databases: { tables: (NativeTable & { metadataComplete: boolean; validRecords: number })[] }[]
}
type Reader = {
  loadTemplateMetadata(version: 'FC 27'): Promise<unknown>
  readTemplateDatabase(options: { version: 'FC 27'; tables: string[] }): Promise<ParsedRoster>
  parseEaFile(bytes: Buffer, options: { metadata: unknown }): ParsedRoster
}

async function prepare() {
  const manifestUrl = process.env.EA_MANIFEST_URL
  const root = process.env.EA_ASSET_BASE_URL
  assert(manifestUrl && root, 'REMOTE_REHEARSAL_SOURCE_REQUIRED')
  const manifest = await boundedOfficialRead(manifestUrl, 512 * 1024)
  const detected = officialSquadReference(manifest.toString('utf8'), root)
  assert.equal(detected.version, '1202', 'REMOTE_REHEARSAL_VERSION_CHANGED')
  assert.equal(detected.schemaHash, schemaHash, 'REMOTE_REHEARSAL_SCHEMA_CHANGED')

  const baselineUrl = new URL(baselineLocation, root)
  assert(baselineUrl.href.startsWith(root), 'REMOTE_REHEARSAL_BASELINE_ORIGIN')
  phase = 'baseline-download'
  const original = await boundedOfficialRead(baselineUrl.href, 16 * 1024 * 1024)
  assert.equal(sha256(original), baselineHash, 'REMOTE_REHEARSAL_BASELINE_HASH_MISMATCH')
  phase = 'target-download'
  const target = await boundedOfficialRead(detected.url, 16 * 1024 * 1024)
  assert.equal(sha256(target), targetHash, 'REMOTE_REHEARSAL_TARGET_HASH_MISMATCH')
  phase = 'decode'
  const readerModule = 'eafc-db-kit'
  const reader = await import(readerModule) as Reader
  const metadata = await reader.loadTemplateMetadata('FC 27')
  const bundledNames = await reader.readTemplateDatabase({ version: 'FC 27', tables: ['playernames'] })
  const names = bundledNames.databases.flatMap(db => db.tables).find(table => table.name === 'playernames')
  assert(names?.metadataComplete && names.validRecords === 43066, 'REMOTE_REHEARSAL_NAMES_INCOMPLETE')
  const detectedAt = new Date().toISOString()
  const decode = (bytes: Buffer, version: string, hash: string, expectedPlayers: number): NativeInput => {
    const result = reader.parseEaFile(unwrapOfficialSquad(bytes), { metadata })
    const tables = result.databases.flatMap(db => db.tables)
    assert(result.metadataComplete && result.warnings.length === 0 &&
      tables.every(table => table.metadataComplete && table.validRecords === table.records.length), 'REMOTE_REHEARSAL_PARSE_INCOMPLETE')
    assert(requiredTables.every(name => tables.some(table => table.name === name)))
    assert.equal(tables.find(table => table.name === 'players')?.validRecords, expectedPlayers)
    return { version, sha256: hash, schemaHash, detectedAt, expectedPlayers, complete: true,
      tables: [...tables, names].map(table => ({ name: table.name, records: table.records })) }
  }
  const before = decode(original, '1199', baselineHash, 22154)
  const after = decode(target, '1202', targetHash, 22246)
  phase = 'reconcile'
  const baseline = nativeWeeklySnapshot(before)
  const identities = baseline.players.filter(player => player.birthDate).map(player =>
    ({ eaId: player.eaId, birthDate: player.birthDate, playerId: 'isolated-' + player.eaId }))
  const prepared = prepareWeeklyCatalog(before, after, identities)
  const nativeRows = Object.fromEntries(nativeTable(after, 'players').map(row => [String(row.playerid), row]))
  const baselineRows = Object.fromEntries(nativeTable(before, 'players').map(row => [String(row.playerid), row]))
  const first = stageLifecycleSnapshot(emptyLifecycle(), baseline, identities, detectedAt, { bootstrap: true, nativeRows: baselineRows })
  const staged = stageLifecycleSnapshot(first.state, prepared.snapshot, identities, detectedAt, { nativeRows, nativeFieldChanges: new Map(prepared.rawChanges.map(change => [change.eaId, change.fields])) })
  const scope = trackingScopeKey(prepared.snapshot.scope)
  const historical = Object.entries(staged.state.streams[scope].game).filter(([, row]) => !row.available)
  for (const [id, row] of historical) {
    assert.equal(staged.state.players[id].playerId, first.state.players[id].playerId)
    assert.deepEqual(row.fields, first.state.streams[scope].game[id].fields)
  }
  const replay = stageLifecycleSnapshot(staged.state, prepared.snapshot, identities, detectedAt, { nativeRows, nativeFieldChanges: new Map(prepared.rawChanges.map(change => [change.eaId, change.fields])) })
  assert(!replay.changed && replay.state === staged.state, 'REMOTE_REHEARSAL_NOT_IDEMPOTENT')
  assert.equal(staged.state.budget.limit, 0)

  // These controls were independently corroborated in the release. Their EA IDs
  // are not Production profile IDs. The native binding is pinned by targetHash.
  const controls = ['77181', '88459', '255578', '264002']
  const positions = { 5: 'ZAG', 10: 'VOL', 25: 'ATA' } as Record<number, string>
  const source = new Map(prepared.snapshot.players.map(row => [row.eaId, row]))
  const candidates = controls.map((id): EaMaleCandidate => {
    const player = source.get(id)
    const raw = nativeRows[id]
    assert(player?.birthDate && typeof player.fields.name === 'string' && raw, 'REMOTE_REHEARSAL_CONTROL_IDENTITY')
    const [club] = player.fields.club as { eaTeamId: number; name: string }[]
    assert(club?.name && positions[Number(raw.preferredposition1)], 'REMOTE_REHEARSAL_CONTROL_CLUB')
    const body: Omit<EaMaleCandidate, 'contentHash'> = {
      eaPlayerId: id, name: player.fields.name, dateOfBirth: player.birthDate,
      primaryPosition: positions[Number(raw.preferredposition1)], overall: Number(raw.overallrating), potential: Number(raw.potential),
      attributes: raw.preferredposition1 === 0 ? keeperRosterAttributes(raw) : outfieldRosterAttributes(raw),
      club: { eaTeamId: String(club.eaTeamId) }, clubStatus: 'KNOWN_CLUB',
      sourceTeamLinks: [{ eaTeamId: String(club.eaTeamId), classification: 'MALE_CLUB' }], issues: ['ISOLATED_REHEARSAL_ONLY']
    }
    assert.equal((player.fields.club as unknown[]).length, 1, 'REMOTE_REHEARSAL_AMBIGUOUS_CONTROL_CLUB')
    return { ...body, contentHash: sha256(JSON.stringify(body)) }
  })
  return { sourceVersion: detected.version, aggregate: prepared.diff.counts, historical: historical.length,
    conflictsHeld: staged.review.length, tasks: Object.keys(staged.state.tasks).length,
    planSha256: trackingHash(prepared.plan.map(row => [row.eaId, row.action, row.identityStatus, row.fields, row.nativeChangedFields])),
    candidates }
}

async function exerciseWriter(candidates: EaMaleCandidate[]) {
  phase = 'database-preflight'
  const temp = process.env.RUNNER_TEMP
  assert(temp && !process.env.DATABASE_URL && !process.env.DIRECT_URL, 'REMOTE_REHEARSAL_ISOLATION_REQUIRED')
  const pool = new Pool({ host: '127.0.0.1', port: 55441, user: 'ea_catalog_rehearsal', database: 'fc27_test', max: 2 })
  try {
    const result = await pool.query("SELECT current_database() AS db,current_user AS role,host(inet_server_addr()) AS host,current_setting('data_directory') AS dir")
    const row = result.rows[0]
    assert.deepEqual([row.db, row.role, row.host], ['fc27_test', 'ea_catalog_rehearsal', '127.0.0.1'])
    assert.equal(await realpath(row.dir), await realpath(path.join(temp, 'fc27-db')))
    const tables = await pool.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")
    assert.equal(tables.rows[0].n, 0, 'REMOTE_REHEARSAL_DATABASE_NOT_FRESH')
    const migrations = 'prisma/migrations'
    phase = 'isolated-migrations'
    for (const dir of (await readdir(migrations)).filter(name => /^\d/.test(name)).sort()) {
      await pool.query(await readFile(path.join(migrations, dir, 'migration.sql'), 'utf8'))
    }
    await pool.query(`INSERT INTO "League" (id,slug,name,country,"updatedAt") VALUES ('isolated-league','isolated','Isolated rehearsal','TEST',now())`)
    for (const teamId of new Set(candidates.map(c => c.club!.eaTeamId))) {
      await pool.query(`INSERT INTO "Club" (id,"externalId",slug,name,"leagueId","updatedAt") VALUES ($1,$2,$1,$1,'isolated-league',now())`,
        ['isolated-' + teamId, teamId])
    }
    const selectionHash = sha256(candidates.map(c => c.contentHash).join('\n'))
    const batchId = 'remote-rehearsal-' + selectionHash.slice(0, 16)
    const batch: EaMaleManifest = { source: { commit: 'isolated-remote-rehearsal', binarySha256: targetHash, rosterDate: null, rightsForPublicUse: 'TEST_ONLY' },
      selectionHash, candidates, batches: [{ id: batchId, status: 'PREPARED_NO_WRITE', clubStatus: 'KNOWN_CLUB', count: candidates.length,
        eaPlayerIds: candidates.map(c => c.eaPlayerId), batchHash: selectionHash, publicationAllowed: false }] }
    const count = async (visibility: string) => (await pool.query('SELECT count(*)::int AS n FROM "Player" WHERE "eaImportVisibility"=$1', [visibility])).rows[0].n
    phase = 'isolated-writer'
    assert.equal(await stageEaMaleBatch(pool, batch, batchId), 'STAGED')
    assert.equal(await stageEaMaleBatch(pool, batch, batchId), 'ALREADY_STAGED')
    assert.equal(await count('STAGED'), candidates.length)
    const approval = { selectionHash, sourceBinarySha256: targetHash, rightsForPublicUse: 'APPROVED' as const, undatedRosterAcknowledged: true as const }
    assert.equal(await publishEaMaleBatch(pool, batch, batchId, { kind: 'disposable' }, approval), 'PUBLISHED')
    assert.equal(await publishEaMaleBatch(pool, batch, batchId, { kind: 'disposable' }, approval), 'ALREADY_PUBLISHED')
    for (const row of candidates) await rollbackEaMaleEntry(pool, row.eaPlayerId)
    assert.equal(await count('PUBLIC'), 0)
    assert.equal(await count('ROLLED_BACK'), candidates.length)
    return { rows: candidates.length, selectionHash, idempotent: true, rollback: true }
  } finally {
    await pool.end()
  }
}

try {
  const { candidates, ...report } = await prepare()
  const writer = await exerciseWriter(candidates)
  console.log(JSON.stringify({ status: 'REMOTE_ISOLATED_REHEARSAL_PASSED', source: 'EA_PC64', requests: 3, ...report,
    writer, providerCredits: 0, productionWrites: 0 }))
} catch (error) {
  const message = error instanceof Error ? error.message : ''
  const known = /^(?:REMOTE_REHEARSAL|EA_WEEKLY|[A-Z]+_)[A-Z0-9_:]+$/.test(message)
  const code = (error as { code?: string }).code
  console.error(JSON.stringify({ status: 'REMOTE_REHEARSAL_STOPPED', phase,
    reason: known ? message : 'UNEXPECTED_FAILURE', code: code && /^(?:[A-Z_]{3,48}|[A-Z0-9]{5})$/.test(code) ? code : null }))
  process.exitCode = 1
}
