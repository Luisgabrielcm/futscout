import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import type { NativeInput, NativeTable } from '../lib/eaWeeklyCatalog'
import { nativeTable, nativeWeeklySnapshot, prepareWeeklyCatalog } from '../lib/eaWeeklyCatalog'
import { trackingHash, trackingScopeKey } from '../lib/eaRosterTracking'
import { emptyLifecycle, stageLifecycleSnapshot } from '../services/catalogLifecycle'
import { boundedOfficialRead, officialSquadReference } from '../services/eaWeeklyRosterWorker'
import { unwrapOfficialSquad } from './readOfficialSquad.mjs'

const tables = ['players', 'teams', 'leagues', 'teamplayerlinks', 'leagueteamlinks', 'playerloans', 'dcplayernames']
const published = {
  version: '1202',
  sha256: '970513498cafc50334ca33ac6932bb045812c9f0406b01b942ed5c9f82e4fdc1',
  location: 'fc/fclive/genxtitle/roster/pc64/squads_20261215_1202_1_1132712664.bin',
  expectedPlayers: 22246,
}
const sha256 = (value: Buffer) => createHash('sha256').update(value).digest('hex')
type Parsed = {
  metadataComplete: boolean
  warnings: unknown[]
  databases: { tables: (NativeTable & { metadataComplete: boolean; validRecords: number })[] }[]
}
type Reader = {
  loadTemplateMetadata(version: 'FC 27'): Promise<unknown>
  readTemplateDatabase(options: { version: 'FC 27'; tables: string[] }): Promise<Parsed>
  parseEaFile(bytes: Buffer, options: { metadata: unknown }): Parsed
}

async function plan() {
  const { EA_MANIFEST_URL: manifestUrl, EA_ASSET_BASE_URL: root, EA_BASELINE_VERSION: baseline,
    EA_EXPECTED_SCHEMA: schema, EA_OBSERVED_MANIFEST_SHA: observed } = process.env
  assert(manifestUrl && root && schema && observed, 'EA_CLOUD_CONFIGURATION_MISSING')
  assert.equal(baseline, published.version, 'EA_CLOUD_PUBLISHED_BASELINE_UNVERIFIED')
  const manifest = await boundedOfficialRead(manifestUrl, 512 * 1024)
  assert.equal(sha256(manifest), observed, 'EA_CLOUD_MANIFEST_CHANGED_DURING_RUN')
  const reference = officialSquadReference(manifest.toString('utf8'), root)
  assert.equal(reference.schemaHash, schema, 'EA_CLOUD_SCHEMA_CHANGED_REVIEW')
  assert(BigInt(reference.version) > BigInt(published.version), 'EA_CLOUD_NEWER_VERSION_REQUIRED')
  const baselineUrl = new URL(published.location, root)
  assert(baselineUrl.href.startsWith(root), 'EA_CLOUD_BASELINE_ORIGIN_MISMATCH')
  const beforeBytes = await boundedOfficialRead(baselineUrl.href, 16 * 1024 * 1024)
  assert.equal(sha256(beforeBytes), published.sha256, 'EA_CLOUD_BASELINE_HASH_MISMATCH')
  const targetBytes = await boundedOfficialRead(reference.url, 16 * 1024 * 1024)
  const packageName = 'eafc-db-kit'
  const reader = await import(packageName) as Reader
  const metadata = await reader.loadTemplateMetadata('FC 27')
  const bundled = await reader.readTemplateDatabase({ version: 'FC 27', tables: ['playernames'] })
  const names = bundled.databases.flatMap(db => db.tables).find(table => table.name === 'playernames')
  assert(names?.metadataComplete && names.records.length === 43066, 'EA_CLOUD_NAMES_INCOMPLETE')
  const detectedAt = new Date().toISOString()
  const decode = (bytes: Buffer, version: string): NativeInput => {
    const result = reader.parseEaFile(unwrapOfficialSquad(bytes), { metadata })
    const decoded = result.databases.flatMap(db => db.tables)
    assert(result.metadataComplete && !result.warnings.length &&
      decoded.every(t => t.metadataComplete && t.validRecords === t.records.length), 'EA_CLOUD_INCOMPLETE_ROSTER')
    assert(tables.every(name => decoded.some(table => table.name === name)), 'EA_CLOUD_REQUIRED_TABLES_MISSING')
    return { version, sha256: sha256(bytes), schemaHash: reference.schemaHash, detectedAt,
      expectedPlayers: decoded.find(t => t.name === 'players')!.validRecords, complete: true,
      tables: [...decoded, names].map(t => ({ name: t.name, records: t.records })) }
  }
  const before = decode(beforeBytes, published.version)
  const after = decode(targetBytes, reference.version)
  assert.equal(before.expectedPlayers, published.expectedPlayers, 'EA_CLOUD_BASELINE_COUNT_MISMATCH')
  assert(after.expectedPlayers >= before.expectedPlayers * 0.95, 'EA_CLOUD_ROSTER_TOO_SMALL')
  const previous = nativeWeeklySnapshot(before), result = prepareWeeklyCatalog(before, after, [])
  const rows = (input: NativeInput) => Object.fromEntries(nativeTable(input, 'players').map(row => [String(row.playerid), row]))
  const first = stageLifecycleSnapshot(emptyLifecycle(), previous, [], detectedAt, { bootstrap: true, nativeRows: rows(before) })
  const staged = stageLifecycleSnapshot(first.state, result.snapshot, [], detectedAt, { nativeRows: rows(after), nativeFieldChanges: new Map(result.rawChanges.map(change => [change.eaId, change.fields])) })
  const scope = trackingScopeKey(result.snapshot.scope)
  const historical = Object.entries(staged.state.streams[scope].game).filter(([, row]) => !row.available)
  for (const [id,row] of historical) assert.deepEqual(row.fields, first.state.streams[scope].game[id]?.fields)
  const replay = stageLifecycleSnapshot(staged.state, result.snapshot, [], detectedAt)
  assert.equal(replay.state, staged.state, 'EA_CLOUD_REPLAY_CHANGED_STATE')
  const excludedTeamNames = new Map([[132727, 'Marketing Team 1'], [132728, 'Marketing Team 2'],
    [132888, 'Placeholder Custom Team Chapter']])
  const excludedTeams = new Set(nativeTable(after, 'teams').flatMap(row =>
    excludedTeamNames.get(Number(row.teamid)) === row.teamname ? [Number(row.teamid)] : []))
  const memberships = new Map<string, number[]>()
  for (const row of nativeTable(after, 'teamplayerlinks')) {
    const id = String(row.playerid)
    const teams = memberships.get(id) ?? []
    teams.push(Number(row.teamid))
    memberships.set(id, teams)
  }
  const taskCounts: Record<string, number> = {}, nonCareerTasks: Record<string, number> = {}
  for (const task of Object.values(staged.state.tasks)) {
    const teams = memberships.get(task.eaId) ?? []
    const counts = teams.length > 0 && teams.every(team => excludedTeams.has(team)) ? nonCareerTasks : taskCounts
    counts[task.kind] = (counts[task.kind] ?? 0) + 1
  }
  console.log(JSON.stringify({ status: 'STAGED_FOR_RELEASE_VALIDATION', previous: published.version, version: reference.version,
    sourceSha256: after.sha256, planSha256: trackingHash(result.plan.map(p => [p.eaId,p.action,p.identityStatus,p.fields,p.nativeChangedFields])),
    counts: result.diff.counts, historicalPreserved: historical.length, held: staged.review.length, taskCounts, nonCareerTasks,
    providerCredits: 0, productionWrites: 0, productionIdentityReconciliation: 'REQUIRED' }))
}

try { await plan() }
catch (error) {
  const message = error instanceof Error ? error.message : ''
  console.error(/^(?:EA_CLOUD|EA_WEEKLY|LIFECYCLE)_[A-Z0-9_:]+$/.test(message) ? message : 'EA_CLOUD_PLAN_FAILED')
  process.exitCode = 1
}
