import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { cache } from 'react'
import { getCountryFlag } from '../../../lib/countryFlags'
import { nationalityMemberships } from '../../../lib/nationalityMembership'
import type { NationalityEvidence } from '../../../services/nationalityEvidence.server'
import { loadCatalogModule } from '../../helpers/loadCatalogModule'

// Synthetic identities only. Actual admission records remain in the private artifact.
const proof: Extract<NationalityEvidence, { sourceKind: 'WIKIDATA' }> = {
  playerId: 'synthetic-person', eaId: '123', birthDate: '2000-01-01', countryCode: 'IT', context: 'PERSONAL', kind: 'CITIZENSHIP',
  status: 'CORROBORATED', sourceKind: 'WIKIDATA', sourceUrl: 'https://www.wikidata.org/wiki/Q123', sourceSha256: 'a'.repeat(64), observedAt: '2026-12-31T00:00:00Z',
  wikidata: { entityId: 'Q123', countryEntityId: 'Q38', property: 'P27', statementId: 'Q123$12345678-1234-1234-1234-123456789012',
    citizenshipPair: ['FR', 'IT'], primaryCountryCode: 'FR', corroboration: 'EXACT_EA_ID_DAY_DOB_PRIOR_PERSONAL_CROSSWALK',
    identityEvidenceSha256: 'b'.repeat(64), selectionSha256: 'c'.repeat(64), querySha256: 'd'.repeat(64), countryMappingQuerySha256: 'e'.repeat(64), queryObservedAt: '2026-12-14T00:00:00Z' },
}
function reader(records: unknown[] = [proof], corrupt = false) {
  const bytes = Buffer.from(JSON.stringify({ schemaVersion: 1, records }))
  return loadCatalogModule<typeof import('../../../services/nationalityEvidence.server')>('services/nationalityEvidence.server.ts', {
    'server-only': {}, '../lib/countryFlags': { getCountryFlag }, '../lib/selectedEaCatalog.server': { selectedEaCatalog: () => null },
    'node:fs': { readFileSync: (file: string) => file.endsWith('binding.json')
      ? Buffer.from(JSON.stringify({ sha256: corrupt ? '0'.repeat(64) : createHash('sha256').update(bytes).digest('hex') })) : bytes },
  })
}
const identity = { id: proof.playerId, eaId: proof.eaId, dateOfBirth: proof.birthDate }

test('Wikidata is corroborated personal citizenship in both contexts, never official or native EA', () => {
  const service = reader()
  assert.equal(service.readNationalityEvidence()[0].sourceKind, 'WIKIDATA')
  for (const context of ['GAME', 'REAL'] as const) {
    assert.deepEqual(JSON.parse(JSON.stringify(service.profileNationalityPresentation(identity, context))), { codes: ['FR', 'IT'], sources: { FR: 'Wikidata', IT: 'Wikidata' } })
    const additional = service.provenAdditionalNationalities(service.readNationalityEvidence(), [{ id: proof.playerId, externalId: proof.eaId, dateOfBirth: new Date(proof.birthDate) }], context)
    const membership = nationalityMemberships([{ id: proof.playerId, nationality: 'France' }], additional)
    assert.deepEqual(membership.map(c => c.slug).sort(), ['fr', 'it'])
  }
})

test('a missing canonical primary uses both explicit P27 claims and does not write or infer a nationality', () => {
  const service = reader(),additional = service.provenAdditionalNationalities(service.readNationalityEvidence(), [{ id: proof.playerId, externalId: proof.eaId, dateOfBirth: new Date(proof.birthDate) }], 'REAL')
  const membership = nationalityMemberships([{ id: proof.playerId, nationality: null }], additional)
  assert.deepEqual(membership.map(c => c.slug).sort(), ['fr', 'it'])
  const { default: Flags } = loadCatalogModule<typeof import('../../../app/components/PlayerNationalityFlags')>('app/components/PlayerNationalityFlags.tsx', {})
  const presentation = service.profileNationalityPresentation(identity, 'REAL')
  const html = renderToStaticMarkup(createElement(Flags, { locale: 'pt', context: 'REAL', primary: null, confirmedAdditional: presentation.codes, additionalSources: presentation.sources }))
  assert.equal((html.match(/width="24" height="18"/g) ?? []).length, 2)
  assert.equal((html.match(/Fonte: Wikidata/g) ?? []).length, 4) // title and accessible name for each flag
})

test('wrong EA, person or DOB cannot display the additional flag', () => {
  const service = reader()
  for (const wrong of [{ ...identity, eaId: '124' }, { ...identity, id: 'someone-else' }, { ...identity, dateOfBirth: '2000-01-02' }]) {
    assert.deepEqual(JSON.parse(JSON.stringify(service.profileNationalityPresentation(wrong, 'REAL'))), { codes: [], sources: {} })
  }
})

const invalid: [string, object][] = [
  ['official status promotion', { ...proof, status: 'VERIFIED' }],
  ['Game source masquerade', { ...proof, context: 'GAME' }],
  ['Real source masquerade', { ...proof, context: 'REAL' }],
  ['unknown source', { ...proof, sourceKind: 'NAME_SIMILARITY' }],
  ['unidentified URL', { ...proof, sourceUrl: 'https://unrelated.invalid/wiki/Q123' }],
  ['missing personal corroboration', { ...proof, wikidata: { ...proof.wikidata, corroboration: 'SAME_NAME' } }],
  ['sporting country is not citizenship', { ...proof, wikidata: { ...proof.wikidata, property: 'P1532' } }],
  ['birthplace is not citizenship', { ...proof, wikidata: { ...proof.wikidata, property: 'P19' } }],
  ['wrong statement owner', { ...proof, wikidata: { ...proof.wikidata, statementId: 'Q999$12345678-1234-1234-1234-123456789012' } }],
  ['missing identity hash', { ...proof, wikidata: { ...proof.wikidata, identityEvidenceSha256: '' } }],
  ['missing selection hash', { ...proof, wikidata: { ...proof.wikidata, selectionSha256: '' } }],
  ['missing mapping hash', { ...proof, wikidata: { ...proof.wikidata, countryMappingQuerySha256: '' } }],
  ['unresolved country code', { ...proof, countryCode: 'GB' }],
  ['three citizenships need separate review', { ...proof, wikidata: { ...proof.wikidata, citizenshipPair: ['FR', 'IT', 'DE'] } }],
  ['duplicate citizenship', { ...proof, wikidata: { ...proof.wikidata, citizenshipPair: ['IT', 'IT'] } }],
  ['primary outside pair', { ...proof, wikidata: { ...proof.wikidata, primaryCountryCode: 'DE' } }],
]
for (const [label, record] of invalid) test(`rejects ${label}`, () => assert.throws(() => reader([record]).readNationalityEvidence(), /NATIONALITY_EVIDENCE/))

test('hash and duplicate personal identity fail closed', () => {
  assert.throws(() => reader([proof], true).readNationalityEvidence(), /NATIONALITY_EVIDENCE_HASH/)
  for (const other of [proof, { ...proof, playerId: 'another' }, { ...proof, eaId: '124' }])
    assert.throws(() => reader([proof, other]).readNationalityEvidence(), /NATIONALITY_EVIDENCE_DUPLICATE_PERSON/)
})

test('archived statement IDs accept q/Q casing without changing ownership or source bytes', () => {
  const archived = { ...proof, wikidata: { ...proof.wikidata, statementId: proof.wikidata.statementId.toLowerCase() } }
  assert.equal(reader([archived]).readNationalityEvidence()[0].sourceKind, 'WIKIDATA')
})

test('country summary cache changes with evidence and rollback preserves the previous empty key', async () => {
  const calls: unknown[][] = []
  let evidence: NationalityEvidence[] = [proof]
  const service = loadCatalogModule<typeof import('../../../services/countryService')>('services/countryService.ts', {
    'server-only': {}, react: { cache }, '../lib/prisma': { prisma: {} },
    './playerService': {},
    './nationalityEvidence.server': { readNationalityEvidence: () => evidence },
    './publicReadProjection.server': { projectPublicRead: async (_kind: string, args: unknown[]) => { calls.push(args); return [] } },
  })
  await service.getCountries('GAME')
  evidence = [{ ...proof, sourceSha256: 'f'.repeat(64) }]
  await service.getCountries('GAME')
  evidence = []
  await service.getCountries('GAME')
  assert.equal(calls.length, 3)
  assert.match(String(calls[0][1]), /^[a-f0-9]{64}$/)
  assert.notEqual(calls[0][1], calls[1][1])
  assert.deepEqual([...calls[2]], ['GAME'])
})

for (const locale of ['pt', 'en'] as const) for (const context of ['GAME', 'REAL'] as const) {
  test(`${locale}/${context}: two equal flags, identified Wikidata, full directory not a squad`, () => {
    const { default: Flags } = loadCatalogModule<typeof import('../../../app/components/PlayerNationalityFlags')>('app/components/PlayerNationalityFlags.tsx', {})
    const presentation = reader().profileNationalityPresentation(identity, context)
    const html = renderToStaticMarkup(createElement(Flags, { locale, context, primary: 'France', confirmedAdditional: presentation.codes, additionalSources: presentation.sources }))
    assert.equal((html.match(/width="24" height="18"/g) ?? []).length, 2)
    assert(html.includes(`${locale === 'pt' ? 'Fonte' : 'Source'}: Wikidata`))
    assert(!html.includes('OFFICIAL') && !html.includes('CORROBORATED') && !html.includes('statementId') && !html.includes('sourceSha256'))
    const urls = [...html.matchAll(/href="([^"]+)"/g)].map(([,s]) => new URL(s.replaceAll('&amp;', '&'), 'https://test.invalid'))
    assert.deepEqual(urls.map(u => u.pathname), [`/${locale}/selecoes/fr`, `/${locale}/selecoes/it`])
    assert(urls.every(u => u.searchParams.get('membershipContext') === context && !u.searchParams.has('squad')))
  })
}
