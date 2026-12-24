// Offline preparation only. No environment, provider, database, import or activation.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { finalizeFC27Identities, selectFC27Salary, type DocumentarySalaryIdentity,
  type DocumentaryBirthException, type SalaryReference } from '../lib/fc27EconomicIdentityFinalization'
import { classifyCareerIdentity, FC27_POLICY, FC27_SALARY_POLICY_VERSION, FC27_SAVE_SHA,
  type CatalogIdentity, type SaveEconomicRow } from '../lib/fc27Economics'

type Retirement = { eaId: string; playerId: string; state: 'RETIRED'; sourceUrl: string; sourceHash: string;
  evidenceRef: string; selection: { revisionId: string; selectionVersion: number; payloadHash: string } }
type Previous = SalaryReference & { eaId: string; sourceRecordHash: string; rawDisplay?: string }
type Inputs = {
  source: SaveEconomicRow[]; priorCatalog: CatalogIdentity[]; proofs: DocumentarySalaryIdentity[];
  exceptions: DocumentaryBirthException[]; retirements: Retirement[]; previousSalaries: [string, Previous][];
  unmatched: { eaId: number; genderRaw: number | null; fictionalEvidence: string | null; cachedOfficialEaIdentity: boolean; reason: string }[];
  catalogLabels: { playerId: string; eaId: string; name: string; realState: string; gameState: string }[];
  sourceIssues: unknown[]; membershipLeads: unknown[]; conflictReview: unknown[];
  frozenSourceHash: string; observedAt: string; catalogCount: number; scopePinsHash: string
  multiSignalReview?: { additionalSourceIssues: unknown[] }
}
const hash = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
const file = path.resolve(process.argv[2] ?? 'audit/output/fc27-economic-preparation/final-identity-v3/inputs-complete.private.json')
const bytes = fs.readFileSync(file), inputs = JSON.parse(bytes.toString('utf8')) as Inputs, inputHash = hash(bytes)
assert.equal(hash(JSON.stringify(inputs.source)), inputs.frozenSourceHash, 'FC27_SOURCE_BINDING_CHANGED')
assert.equal(FC27_POLICY.enabled, false, 'PREPARATION_MUST_NOT_ACTIVATE_RUNTIME')
assert.equal(FC27_POLICY.commercialRights, 'UNKNOWN', 'REVIEW_THE_NEW_AUTHORIZATION_BEFORE_EXECUTION')
assert.equal(inputs.catalogCount, inputs.priorCatalog.length)
const processorHash = hash(fs.readFileSync(new URL(import.meta.url)))
const out = path.resolve('audit/output/fc27-economic-preparation/final-identity-v3',
  'run-' + inputHash.slice(0, 16) + '-' + processorHash.slice(0, 8))
if (fs.existsSync(path.join(out, 'report.private.json'))) {
  console.log(JSON.stringify({ status: 'EXISTING_OFFLINE_CHECKPOINT_REUSED', out, inputHash }))
  process.exit(0)
}
const reconciled = finalizeFC27Identities(inputs.source, inputs.priorCatalog, inputs.proofs, inputs.exceptions)
const source = new Map(inputs.source.map(p => [String(p.eaId), p])), previous = new Map(inputs.previousSalaries)
assert.equal(previous.size, inputs.previousSalaries.length, 'DUPLICATE_PREVIOUS_PLAYER')
const labels = new Map(inputs.catalogLabels.map(p => [p.playerId, p])), retirements = new Map(inputs.retirements.map(p => [p.playerId, p]))
const count = () => ({ catalog: inputs.catalogCount, knownReference: 0, positiveEurWeek: 0, zeroConfirmedRetired: 0,
  unnormalizedPreviousReference: 0, unknown: 0, bySource: {} as Record<string, number> })
const coverage = { GAME: count(), REAL: count() }, before = { GAME: count(), REAL: count() }
type ExportRow = { playerId: string; eaId: string | null; name: string | null; context: 'GAME' | 'REAL';
  classification: string; method: string; amount: number | null; currency: string | null; period: string | null;
  canonicalBirthDate: string | null; sourceBirthDate: string | null; birthExceptionRef: string | null;
  sourceSaveSha256: string | null; sourceRecordSha256: string | null; sourceEvidenceRef: string | null; contractPolicy: string; clausePolicy: string;
  rights: 'UNKNOWN'; validation: 'OFFLINE_DRAFT_NOT_PUBLICATION_AUTHORIZED' }
const exported: ExportRow[] = []
function add(target: ReturnType<typeof count>, selected: SalaryReference | undefined) {
  if (!selected) { target.unknown++; return }
  target.knownReference++; target.bySource[selected.kind] = (target.bySource[selected.kind] ?? 0) + 1
  if (selected.kind === 'CONFIRMED_RETIREMENT') target.zeroConfirmedRetired++
  else if (selected.amount !== null && selected.amount > 0 && selected.currency === 'EUR' && selected.period === 'WEEK') target.positiveEurWeek++
  else target.unnormalizedPreviousReference++
}
const existingPositiveIds = new Set<string>(), fc27Game = new Set<string>(), fc27Real = new Set<string>()
let preservedAbsentSave = 0, fictionalGame = 0, retiredBornInSave = 0
const absentSaveReferenceStates: Record<string, number> = {}
for (const local of reconciled.catalog) {
  const row = source.get(local.externalId ?? ''), classification = classifyCareerIdentity(row, [local])
  const old = previous.get(local.id), retired = retirements.get(local.id)
  if (retired) {
    assert.equal(retired.eaId, local.externalId)
    assert.equal(labels.get(local.id)?.realState, 'RETIRED')
    assert(/^[a-f0-9]{64}$/.test(retired.sourceHash) && /^[a-f0-9]{64}$/.test(retired.evidenceRef))
    assert(retired.selection?.revisionId && retired.selection?.selectionVersion > 0, 'RETIREMENT_SELECTION_BINDING_REQUIRED')
    if (row) retiredBornInSave++
  }
  if (!row && old && !['GENERIC_GAME_ONLY', 'SIMULATION_GAME_ONLY'].includes(old.kind)) {
    preservedAbsentSave++
    const state = labels.get(local.id)?.realState ?? 'UNKNOWN'
    absentSaveReferenceStates[state] = (absentSaveReferenceStates[state] ?? 0) + 1
  }
  if (classification === 'FICTIONAL_GAME_PLAYER') fictionalGame++
  for (const context of ['GAME', 'REAL'] as const) {
    const eligible = row && ['GAME_AND_REAL', ...(context === 'GAME' ? ['GAME_ONLY', 'FICTIONAL_GAME_PLAYER'] : [])].includes(classification)
    const extracted: SalaryReference | undefined = eligible ? { kind: 'FC27_EXTRACTED', amount: row.wageOriginalRaw, currency: 'EUR', period: 'WEEK' } : undefined
    if (eligible) {
      assert(Number.isSafeInteger(row.wageOriginalRaw) && row.wageOriginalRaw > 0)
      ;(context === 'GAME' ? fc27Game : fc27Real).add(local.id)
    }
    const fictionalReal = context === 'REAL' && (classification === 'FICTIONAL_GAME_PLAYER' || local.realIdentityEvidence?.status === 'FICTIONAL_CONFIRMED')
    const prior = fictionalReal ? undefined : selectFC27Salary(context, undefined, old, false)
    add(before[context], prior)
    const selected = fictionalReal ? undefined : selectFC27Salary(context, extracted, old, !!retired)
    add(coverage[context], selected)
    if (old && old.amount !== null && old.amount > 0) existingPositiveIds.add(local.id)
    exported.push({ playerId: local.id, eaId: local.externalId, name: labels.get(local.id)?.name ?? null,
      context, classification, method: selected?.kind ?? 'UNKNOWN', amount: selected?.amount ?? null,
      currency: selected?.currency ?? null, period: selected?.period ?? null,
      canonicalBirthDate: local.birthDate, sourceBirthDate: row?.birthDate ?? null,
      birthExceptionRef: local.saveBirthException?.evidenceRef ?? null,
      sourceSaveSha256: selected?.kind === 'FC27_EXTRACTED' ? FC27_SAVE_SHA : null,
      sourceRecordSha256: selected?.kind === 'FC27_EXTRACTED' ? hash(JSON.stringify(row)) : old?.sourceRecordHash ?? null,
      sourceEvidenceRef: selected?.kind === 'CONFIRMED_RETIREMENT' ? retired?.evidenceRef ?? null :
        selected?.kind === 'FC27_EXTRACTED' ? local.realIdentityEvidence?.evidenceRef ?? null : old?.sourceRecordHash ?? null,
      contractPolicy: context === 'REAL' ? 'PRESERVE_CONFIRMED_REAL_ELSE_FC27_YEAR' : 'FC27_YEAR',
      clausePolicy: context === 'REAL' ? 'PRESERVE_CONFIRMED_REAL_ELSE_FC27_POSITIVE_ZERO_UNKNOWN' : 'FC27_POSITIVE_ZERO_UNKNOWN',
      rights: 'UNKNOWN', validation: 'OFFLINE_DRAFT_NOT_PUBLICATION_AUTHORIZED' })
  }
}
for (const context of ['GAME', 'REAL'] as const) {
  assert.equal(coverage[context].knownReference + coverage[context].unknown, inputs.catalogCount)
  assert.equal(Object.values(coverage[context].bySource).reduce((a, b) => a + b, 0), coverage[context].knownReference)
  assert.equal(before[context].knownReference + before[context].unknown, inputs.catalogCount)
}
assert.equal(new Set(exported.map(p => p.playerId + ':' + p.context)).size, inputs.catalogCount * 2)
const changed = reconciled.decisions.filter(p => p.before !== p.after), birthResolved = changed.filter(p => p.before === 'IDENTITY_CONFLICT')
const gameOnlyResolved = changed.filter(p => p.before === 'GAME_ONLY')
const releaseBinding = { policy: FC27_SALARY_POLICY_VERSION, sourceInputSha256: inputs.frozenSourceHash,
  identityManifestSha256: hash(JSON.stringify(reconciled.catalog)), proofsSha256: hash(JSON.stringify(inputs.proofs)),
  birthExceptionsSha256: hash(JSON.stringify(inputs.exceptions)), retirementSelectionsSha256: hash(JSON.stringify(inputs.retirements)),
  previousReferencesSha256: hash(JSON.stringify(inputs.previousSalaries)), observedAt: inputs.observedAt, processorHash }
const sourceIssues = [...inputs.sourceIssues, ...(inputs.multiSignalReview?.additionalSourceIssues ?? [])]
const report = { status: 'ECONOMIC_V3_OFFLINE_PREPARED_COMMERCIAL_GATE_BLOCKED', inputHash, processorHash,
  draftArtifactHash: hash(JSON.stringify(releaseBinding)),
  policy: FC27_SALARY_POLICY_VERSION, reusedSnapshotAt: inputs.observedAt, catalog: inputs.catalogCount,
  sourcePlayers: inputs.source.length, realIdentityAdditional: gameOnlyResolved.length,
  birthConflictsResolvedWithoutDobWrites: birthResolved.length,
  remainingGameOnly: reconciled.decisions.filter(p => p.after === 'GAME_ONLY').length,
  remainingBirthConflicts: reconciled.decisions.filter(p => p.after === 'IDENTITY_CONFLICT').length,
  unmatched: inputs.unmatched.filter(p => !p.fictionalEvidence).length,
  unmatchedFemaleRawGender1: inputs.unmatched.filter(p => !p.fictionalEvidence && p.genderRaw === 1).length,
  unmatchedMaleRawGender0: inputs.unmatched.filter(p => !p.fictionalEvidence && p.genderRaw === 0).length,
  unmatchedWithCachedOfficialIdentity: inputs.unmatched.filter(p => !p.fictionalEvidence && p.cachedOfficialEaIdentity).length,
  unmatchedFictional: inputs.unmatched.filter(p => !!p.fictionalEvidence).length,
  localFictionalGameOnly: fictionalGame, retirementsPrepared: retirements.size, retiredPresentInSave: retiredBornInSave,
  fc27Eligible: { game: fc27Game.size, real: fc27Real.size },
  beforeReferencesFromReceipts: before, projectedCoverage: coverage,
  previousAbsentSaveReferencesRetained: preservedAbsentSave, absentSaveReferenceStates,
  existingPositiveReferenceIds: existingPositiveIds.size, sourceIssueRecordsHeld: sourceIssues.length,
  protected: { marketValueWrites: 0, identityWrites: 0, playerCreates: 0, playerDeletes: 0, productionWrites: 0,
    currentProductionSha: '3bffd58bc5dd60625f28eda39ff55f753020d0ca', privateValueScope: 21, previousGenericGameRows: 45 },
  publication: { commercialRights: 'UNKNOWN', enabled: false, executableImportCommandsGenerated: 0,
    scope: 'Receipt-based offline projection; execution requires unchanged identities, retirement selections and public heads',
    previousSourceStack: 'Research/Manual and Game-only simulations; old optional FUTSCOUT_WAGE_ENABLED source is not silently enabled' } }
fs.mkdirSync(out, { recursive: true })
const emit = (name: string, value: unknown) => fs.writeFileSync(path.join(out, name), JSON.stringify(value, null, 2), { flag: 'wx' })
emit('identities.private.json', reconciled); emit('salary-draft.private.json', exported); emit('retirements.private.json', inputs.retirements)
emit('release-binding.private.json', releaseBinding)
emit('birth-exceptions.private.json', inputs.exceptions); emit('unmatched.private.json', inputs.unmatched)
emit('remaining-review.private.json', { identities: reconciled.decisions.filter(p => ['GAME_ONLY', 'IDENTITY_CONFLICT'].includes(p.after)),
  sourceIssues, birthConflicts: inputs.conflictReview })
const csvKeys = Object.keys(exported[0]) as (keyof ExportRow)[], quote = (v: unknown) => '"' + String(v ?? '').replaceAll('"', '""') + '"'
fs.writeFileSync(path.join(out, 'salary-draft.private.csv'), [csvKeys.map(quote).join(','),
  ...exported.map(r => csvKeys.map(k => quote(r[k])).join(','))].join('\n') + '\n', { flag: 'wx' })
emit('report.private.json', report)
emit('manifest.private.json', { policy: FC27_SALARY_POLICY_VERSION, inputHash, processorHash,
  files: fs.readdirSync(out).map(f => ({ file: f, sha256: hash(fs.readFileSync(path.join(out, f))) })),
  rights: 'UNKNOWN', publicationAuthorized: false })
console.log(JSON.stringify({ ...report, out }, null, 2))
