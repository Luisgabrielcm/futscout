import * as birthIdentity from '../../../lib/fc27BirthReferencePolicy'
import test from 'node:test'
import assert from 'node:assert/strict'
import { finalizeFC27Identities, selectFC27Salary, type DocumentarySalaryIdentity } from '../../../lib/fc27EconomicIdentityFinalization'
import { classifyCareerIdentity, FC27_POLICY, fc27PublicationReady, type CatalogIdentity, type SaveEconomicRow } from '../../../lib/fc27Economics'
import { prepareFC27Writes } from '../../../services/fc27EconomicPreparation'
import { economicFingerprint } from '../../../lib/economicData/value'
import { createPlayerEconomicWriter } from '../../../services/playerEconomicPersistence'
import { authorizeMaintenanceStage } from '../../../services/economicWriterMaintenance'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'
import * as fc27 from '../../../lib/fc27Economics'

const row: SaveEconomicRow = { eaId: 123, birthDate: '2000-01-02', wageOriginalRaw: 321,
  contractValidUntilRaw: 2029, releaseClauseRaw: 0, fictionalEvidence: null }
const local: CatalogIdentity = { id: 'p', externalId: '123', birthDate: row.birthDate, hasRealIdentity: false }
const proof: DocumentarySalaryIdentity = { eaId: 123, birthDate: row.birthDate!, sourceBirthDate: row.birthDate,
  scope: 'REAL_IDENTITY', identityVerified: true, sourceUrl: 'https://example.test/player',
  sourceHash: 'a'.repeat(64), evidenceRef: 'b'.repeat(64) }
const exception = { eaId: 123, canonicalBirthDate: '2000-01-01', saveBirthDate: row.birthDate!,
  evidenceRef: 'c'.repeat(64), exactSaveNameConfirmed: true, officialCanonicalBirthConfirmed: true, officialPageHash: 'd'.repeat(64) }

test('archived exact identity adds Real eligibility without an API ID or mutation', () => {
  const r = finalizeFC27Identities([row], [local], [proof], [])
  assert.equal(classifyCareerIdentity(row, [r.catalog[0]]), 'GAME_AND_REAL')
  assert.equal(classifyCareerIdentity(row, [local]), 'GAME_ONLY')
  assert.equal(r.databaseWrites, 0)
  assert.equal(r.identitiesCreated, 0)
  assert.equal(fc27PublicationReady(FC27_POLICY), false)
})

test('membership-only, contradictory birthdays, wrong IDs and fictional records remain held', () => {
  for (const proofs of [[{ ...proof, scope: 'REAL_CLUB_MEMBERSHIP_ONLY' as const }], [{ ...proof, eaId: 456 }],
    [{ ...proof, sourceBirthDate: '2000-01-03' }], [proof, { ...proof, birthDate: '2000-01-03', sourceBirthDate: '2000-01-03' }]]) {
    assert.equal(finalizeFC27Identities([row], [local], proofs, []).decisions[0].after, 'GAME_ONLY')
  }
  assert.equal(finalizeFC27Identities([{ ...row, fictionalEvidence: 'YOUTH' }], [local], [proof], []).decisions[0].after, 'FICTIONAL_GAME_PLAYER')
  assert.equal(finalizeFC27Identities([row], [], [proof], []).catalog.length, 0)
  assert.throws(() => finalizeFC27Identities([row], [local, local], [proof], []), /DUPLICATE_CATALOG/)
})

test('explicit multi-signal native/real roster binding permits only the identified game reference', () => {
  const roster = { ...proof, sourceBirthDate: null, scope: 'REAL_IDENTITY_GAME_REFERENCE' as const,
    rosterBinding: { exactUniqueNativeFullName: true, exactOfficialEaId: true, exactNativeClub: true,
      documentedPlayingRole: true, noNationalityConflict: true, nativeSourceHash: 'c'.repeat(64),
      priorDecisionHash: 'd'.repeat(64), realBirthDocumented: false as const } }
  assert.equal(finalizeFC27Identities([row], [local], [roster], []).decisions[0].after, 'GAME_AND_REAL')
  for (const override of [{ exactUniqueNativeFullName: false }, { exactNativeClub: false },
    { documentedPlayingRole: false }, { noNationalityConflict: false }, { exactOfficialEaId: false }]) {
    assert.equal(finalizeFC27Identities([row], [local], [{ ...roster,
      rosterBinding: { ...roster.rosterBinding, ...override } }], []).decisions[0].after, 'GAME_ONLY')
  }
  assert.equal(roster.rosterBinding.realBirthDocumented, false)
})

test('documented save-DOB exception preserves canonical identity and both dates in immutable metadata', () => {
  const canonical = { ...local, birthDate: exception.canonicalBirthDate }
  const r = finalizeFC27Identities([row], [canonical], [], [exception])
  assert.equal(r.catalog[0].birthDate, canonical.birthDate)
  assert.equal(r.decisions[0].after, 'GAME_AND_REAL')
  assert.equal(classifyCareerIdentity({ ...row, birthDate: '2000-01-03' }, r.catalog), 'IDENTITY_CONFLICT')
  const gate = { ...FC27_POLICY, enabled: true, artifactHash: 'e'.repeat(64),
    commercialRights: 'CONFIRMED' as const, rightsEvidence: 'SYNTHETIC_TEST_ONLY' }
  const writes = prepareFC27Writes([row], r.catalog, gate, '2026-12-04T12:00:00Z').writes
  assert.equal(writes.length, 3)
  assert(writes.every(w => w.state.field !== 'MARKET_VALUE' && w.selectCurrent === false))
  assert.equal(writes[0].state.metadata.fc27BirthDate, canonical.birthDate)
  assert.equal(writes[0].state.metadata.fc27SourceBirthDate, row.birthDate)
  assert.equal(writes[0].state.metadata.fc27BirthExceptionRef, exception.evidenceRef)
  assert.doesNotThrow(() => economicFingerprint(writes[0].state))
  assert.throws(() => economicFingerprint({ ...writes[0].state, metadata: {
    ...writes[0].state.metadata, fc27BirthExceptionRef: 'NONE' } }), /BIRTH_EXCEPTION/)
  assert.equal(prepareFC27Writes([row], r.catalog, FC27_POLICY).writes.length, 0)
})

test('a DOB exception cannot waive missing name evidence, change EA ID, or override fiction', () => {
  const canonical = { ...local, birthDate: exception.canonicalBirthDate }
  for (const e of [{ ...exception, exactSaveNameConfirmed: false }, { ...exception, eaId: 456 },
    { ...exception, officialCanonicalBirthConfirmed: false }, { ...exception, evidenceRef: 'invalid' }]) {
    assert.equal(finalizeFC27Identities([row], [canonical], [], [e]).decisions[0].after, 'IDENTITY_CONFLICT')
  }
  assert.equal(finalizeFC27Identities([{ ...row, fictionalEvidence: 'YOUTH' }], [canonical], [], [exception]).decisions[0].after, 'IDENTITY_CONFLICT')
})

test('context selection deduplicates precedence, preserves absent active players and never puts simulation into Real', () => {
  const fc = { kind: 'FC27_EXTRACTED', amount: 321, currency: 'EUR', period: 'WEEK' }
  const old = { kind: 'PREVIOUS_RESEARCH', amount: 100, currency: 'EUR', period: 'WEEK' }
  assert.equal(selectFC27Salary('GAME', fc, old, true), fc)
  assert.equal(selectFC27Salary('REAL', fc, old, false), fc)
  assert.equal(selectFC27Salary('REAL', undefined, old, false), old)
  assert.equal(selectFC27Salary('REAL', fc, old, true)?.amount, 0)
  assert.equal(selectFC27Salary('REAL', undefined, { ...old, kind: 'GENERIC_GAME_ONLY' }, false), undefined)
  assert.equal(selectFC27Salary('REAL', undefined, undefined, false), undefined)
})

test('FC27 writer checks canonical DOB inside its transaction before staging and never retries a conflict', async () => {
  const canonical = { ...local, birthDate: exception.canonicalBirthDate }
  const r = finalizeFC27Identities([row], [canonical], [], [exception])
  const gate = { ...FC27_POLICY, enabled: true, artifactHash: 'e'.repeat(64),
    commercialRights: 'CONFIRMED' as const, rightsEvidence: 'SYNTHETIC_TEST_ONLY' }
  const plan = prepareFC27Writes([row], r.catalog, gate, '2026-12-04T12:00:00Z').writes[0]
  let transactions = 0, stateReads = 0, birth = new Date('1999-01-01')
  const tx = { $queryRaw: async () => [{ admitted: true }],
    player: { findUnique: async () => ({ externalId: '123', dateOfBirth: birth }) },
    playerEconomicState: { findUnique: async () => { stateReads++; throw Error('STOP_AFTER_IDENTITY_GUARD') } } }
  const client = { $transaction: async (work: (value: typeof tx) => Promise<unknown>) => { transactions++; return work(tx) } }
  authorizeMaintenanceStage(client, async () => {})
  const writer = createPlayerEconomicWriter(client as unknown as Parameters<typeof createPlayerEconomicWriter>[0],
    [{ provider: 'FC27_CAREER', context: 'EA_CAREER', field: 'WAGE_WEEKLY', evidenceRef: 'SYNTHETIC_TEST_ONLY' }])
  await assert.rejects(writer(plan), /BIRTH_IDENTITY_CONFLICT/)
  assert.equal(transactions, 1); assert.equal(stateReads, 0)
  birth = new Date(exception.canonicalBirthDate)
  await assert.rejects(writer(plan), /STOP_AFTER_IDENTITY_GUARD/)
  assert.equal(stateReads, 1)
  await assert.rejects(writer({ ...plan, expectedBirthDate: undefined }), /STAGING_OR_BIRTH_BINDING_REQUIRED/)
  assert.equal(transactions, 2)
})

test('reader confirms an explicit save-date exception against canonical DOB and rejects mixed proof fields', async () => {
  const canonical = { ...local, birthDate: exception.canonicalBirthDate }
  const r = finalizeFC27Identities([row], [canonical], [], [exception])
  const gate = { ...FC27_POLICY, enabled: true, artifactHash: 'e'.repeat(64),
    commercialRights: 'CONFIRMED' as const, rightsEvidence: 'SYNTHETIC_TEST_ONLY' }
  const plans = prepareFC27Writes([row], r.catalog, gate, '2026-12-04T12:00:00Z').writes
  let birthday = new Date(exception.canonicalBirthDate)
  const decimal = (s: string | null) => s === null ? null : { toString: () => s, greaterThan: (n: number) => Number(s) > n }
  let states = plans.map(p => ({ ...p.state, amount: decimal(p.state.amount),
    contractUntil: p.state.contractUntil ? new Date(p.state.contractUntil) : null }))
  const reader = loadCatalogModule<typeof import('../../../services/fc27EconomicRead.server')>('services/fc27EconomicRead.server.ts', {
    'server-only': {}, '../lib/fc27BirthReferencePolicy': birthIdentity, '../lib/fc27EaIdentityPolicy': { FC27_EA_IDENTITY_POLICY: { enabled: false, artifactHash: 'disabled' } }, '../lib/fc27Economics': fc27, '../lib/prismaReadOnly': {},
  })
  const tx = { player: { findMany: async () => [{ id: 'p', externalId: '123', dateOfBirth: birthday }] },
    playerEconomicState: { findMany: async () => states } } as unknown as Parameters<typeof reader.readFC27EconomicBatch>[0]
  assert.equal((await reader.readFC27EconomicBatch(tx, ['p'], 'REAL', gate)).get('p')?.salary?.amount, 321)
  birthday = new Date(row.birthDate!)
  assert.equal((await reader.readFC27EconomicBatch(tx, ['p'], 'REAL', gate)).size, 0)
  birthday = new Date(exception.canonicalBirthDate)
  states = states.map((s, i) => i === 1 ? { ...s, metadata: { ...s.metadata, fc27BirthExceptionRef: 'f'.repeat(64) } } : s)
  assert.equal((await reader.readFC27EconomicBatch(tx, ['p'], 'REAL', gate)).size, 0)
})
