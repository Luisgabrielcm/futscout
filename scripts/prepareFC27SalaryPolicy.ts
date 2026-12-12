// Offline only: reuse frozen catalog/coverage receipts and cached official EA
// identities. Never loads environment files, a DB client or a network provider.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { reconcileFC27Identities, type OfficialEaIdentity } from '../lib/fc27IdentityReconciliation'
import { careerView, classifyCareerIdentity, FC27_POLICY, FC27_SALARY_POLICY_VERSION, type CatalogIdentity,
  type FC27Gate, type SaveEconomicRow } from '../lib/fc27Economics'
import { catalogEconomics } from '../lib/fc27CatalogEconomics'
import { prepareFC27Writes } from '../services/fc27EconomicPreparation'
import type { ManualEconomic } from '../services/adminEconomic.server'
import type { PublishedWage } from '../lib/wagePublication'

// v2 outputs are immutable checkpoints. The v3 preparation has a separate CLI
// and never fabricates commercial authorization to regenerate executable plans.
if (String(FC27_SALARY_POLICY_VERSION) !== 'fc27-game-real-salary-v2')
  throw Error('FC27_V2_CHECKPOINT_PRESERVED_USE_scripts/finalizeFC27Economics.ts')

const base = path.resolve('audit/output/fc27-economic-preparation')
const cache = path.resolve('audit/output/ea-fc27-capture')
const out = path.join(base, 'salary-policy-v2')
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex')
const read = <T,>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8'))
const source = read<SaveEconomicRow[]>(path.join(base, 'source-input.private.json'))
const snapshot = read<{ commit: string; sourceInputSha256: string; readCompletedAt: string; catalog: CatalogIdentity[];
  manual: [string, ManualEconomic][]; validPublishedWages: [string, PublishedWage][]; publicationHead: unknown }>(path.join(base, 'coverage-projection-snapshot.private.json'))
if (hash(JSON.stringify(source)) !== snapshot.sourceInputSha256) throw Error('FC27_FROZEN_SOURCE_MISMATCH')
const manifest = read<{ kind: string; pages: { file: string; hash: string }[] }>(path.join(cache, 'manifest.private.json'))
if (manifest.kind !== 'EA_FC27_CAPTURE') throw Error('OFFICIAL_CACHE_MANIFEST_REQUIRED')
const official: OfficialEaIdentity[] = []
for (const entry of manifest.pages) {
  if (path.basename(entry.file) !== entry.file) throw Error('OFFICIAL_CACHE_PATH_INVALID')
  const bytes = fs.readFileSync(path.join(cache, entry.file))
  if (hash(bytes) !== entry.hash) throw Error('OFFICIAL_IDENTITY_CACHE_CHANGED')
  const page = JSON.parse(bytes.toString('utf8')) as { provenance: { provider: string; gameVersionEvidenceUrl: string };
    players: { id: number; birthdate: string }[] }
  if (page.provenance.provider !== 'ea-ratings' || page.provenance.gameVersionEvidenceUrl !== 'https://www.ea.com/games/ea-sports-fc/ratings')
    throw Error('OFFICIAL_IDENTITY_PROVENANCE_REQUIRED')
  for (const p of page.players) {
    const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) 12:00:00 AM$/.exec(p.birthdate ?? '')
    if (!date) continue
    official.push({ eaId: p.id, birthDate: `${date[3]}-${date[1].padStart(2, '0')}-${date[2].padStart(2, '0')}`,
      provider: 'ea-ratings', sourceUrl: page.provenance.gameVersionEvidenceUrl,
      evidenceHash: hash(JSON.stringify({ pageHash: entry.hash, eaId: p.id, birthdate: p.birthdate })) })
  }
}
const reconciliation = reconcileFC27Identities(source, snapshot.catalog, official)
const observedAt = snapshot.readCompletedAt
const releaseBinding = { policy: FC27_SALARY_POLICY_VERSION, sourceInputSha256: snapshot.sourceInputSha256,
  identityManifestSha256: hash(JSON.stringify(reconciliation)), observedAt }
const approvedArtifactHash = hash(JSON.stringify(releaseBinding))
const index = new Map(reconciliation.catalog.map(p => [p.externalId, p]))
const original = new Map(snapshot.catalog.map(p => [p.id, p]))
const manual = new Map(snapshot.manual), wages = new Map(snapshot.validPublishedWages)
// DTO conversion from the already parsed private snapshot; importing the admin
// server module would initialize a database client, which is forbidden here.
const manualWage = (playerId: string, entry: ManualEconomic | undefined): PublishedWage | undefined => entry?.salary ? {
  playerId, weeklyEur: Number(entry.salary.weeklyEur), kind: 'MANUAL', source: 'FutScout', period: null,
  confidence: 'LOW', contractVerified: false,
  classification: { taxType: entry.salary.taxType, composition: entry.salary.composition, method: 'MANUAL_ENTRY' },
} : undefined
// Explicitly synthetic capability for preparation/counting; never changes the
// disabled runtime policy or claims commercial authorization for the dataset.
const simulation: FC27Gate = { ...FC27_POLICY, enabled: true, artifactHash: approvedArtifactHash }
const game = new Map(), real = new Map(), beforeReal = new Map()
const holds: Record<string, number> = {}, mismatches: unknown[] = []
for (const row of source) {
  const local = index.get(String(row.eaId))
  const kind = classifyCareerIdentity(row, local ? [local] : [])
  if (!local || !['GAME_AND_REAL', 'GAME_ONLY', 'FICTIONAL_GAME_PLAYER'].includes(kind)) {
    holds[kind] = (holds[kind] ?? 0) + 1
    if (kind === 'IDENTITY_CONFLICT') mismatches.push({ eaId: row.eaId, playerId: local?.id, saveDob: row.birthDate,
      catalogDob: local?.birthDate, reason: 'DOB_OR_IDENTITY_CONFLICT_NO_AUTOMATIC_CORRECTION' })
    continue
  }
  const view = careerView(row, simulation)!
  game.set(local.id, view)
  if (kind === 'GAME_AND_REAL') real.set(local.id, view)
  if (original.get(local.id)?.hasRealIdentity) beforeReal.set(local.id, view)
}
const measure = (context: 'GAME' | 'REAL', published: boolean) => {
  const count = { salary: 0, fc27Salary: 0, alternativeSalary: 0, estimatedSalary: 0, manualSalary: 0,
    historicalSalary: 0, contract: 0, positiveClause: 0, unknownSalary: 0 }
  for (const p of reconciliation.catalog) {
    const m = manual.get(p.id), wage = manualWage(p.id, m) ?? (published ? wages.get(p.id) : undefined)
    const view = context === 'GAME' ? game.get(p.id) : real.get(p.id)
    const projection = catalogEconomics(context, view, m, wage, p.id)
    if (projection.weeklyEur !== null) {
      count.salary++
      if (view?.salary) count.fc27Salary++
      else {
        count.alternativeSalary++
        if (wage?.kind === 'ESTIMATE') count.estimatedSalary++
        else if (wage?.kind === 'MANUAL') count.manualSalary++
        else if (wage?.kind === 'HISTORICAL_REFERENCE') count.historicalSalary++
      }
    } else count.unknownSalary++
    if (projection.contractYear !== null) count.contract++
    if (projection.clauseEur !== null && projection.clauseEur > 0) count.positiveClause++
  }
  return count
}
const before = read<Record<string, unknown>>(path.join(base, 'coverage-final-detail.private.json'))
const plans = prepareFC27Writes(source, reconciliation.catalog, simulation, observedAt)
const report = { policy: FC27_SALARY_POLICY_VERSION, status: 'OFFLINE_PREPARED_NOT_IMPORTED_NOT_PUBLISHED',
  sourceInputSha256: snapshot.sourceInputSha256, reusedSnapshotAt: snapshot.readCompletedAt, releaseBinding, approvedArtifactHash,
  officialIdentityRecords: official.length,
  newlyConfirmedWithoutExternalLink: reconciliation.decisions.filter(d => d.decision === 'REAL_CONFIRMED_OFFICIAL_EA_ID_AND_DOB').length,
  eligibleFc27Game: game.size, eligibleFc27Real: real.size, previouslyLinkedReal: beforeReal.size,
  ifPublishedWageEnabled: { game: measure('GAME', true), real: measure('REAL', true) },
  ifPublishedWageDisabled: { game: measure('GAME', false), real: measure('REAL', false) },
  baselineTechnicalGame: before.game, baselineTechnicalRealWithWageEnabled: before.realWithPublishedWageSourceEnabled,
  holds, retiredConfirmedByThisEvidence: 0, licensingStatus: 'NOT_INFERRED_FROM_CLUB_OR_LEAGUE',
  fixtureClassification: 'Only explicit fictional evidence; absence is not proof of fiction or retirement',
  denominator: { catalog: snapshot.catalog.length, source: source.length, eligibleContextTotal: 'UNKNOWN_WITHOUT_ALL_ACTIVITY_AND_REAL_IDENTITY_EVIDENCE' },
  operationalAuthority: 'User request FutScout — Política salarial definitiva e publicação Game/Real',
  commercialRights: FC27_POLICY.commercialRights, runtimeEnabled: FC27_POLICY.enabled,
  proposedWrites: plans.writes.length, proposedPlansSha256: hash(JSON.stringify(plans.writes)),
  productionQueries: 0, productionWrites: 0, marketValueWrites: 0 }
fs.mkdirSync(out, { recursive: true })
for (const [name, value] of Object.entries({ report, releaseBinding, identities: reconciliation, conflicts: mismatches, plans: plans.writes })) {
  const target = path.join(out, `${name}.private.json`), temporary = `${target}.tmp`
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2)); fs.renameSync(temporary, target)
}
console.log(JSON.stringify(report, null, 2))
