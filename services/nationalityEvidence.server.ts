import 'server-only'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { getCountryFlag } from '../lib/countryFlags'
import type { NationalityMember } from '../lib/nationalityMembership'
import { selectedEaCatalog } from '../lib/selectedEaCatalog.server'

type Identity = { id: string; externalId: string | null; dateOfBirth: Date | null }
type EvidenceBase = { playerId: string; eaId: string; birthDate: string; countryCode: string;
  kind: 'CITIZENSHIP'; sourceUrl: string; sourceSha256: string; observedAt: string }
export type NationalityEvidence = EvidenceBase & (
  { context: 'GAME' | 'REAL'; status: 'VERIFIED'; sourceKind: 'EA_SQUADS' | 'OFFICIAL_CITIZENSHIP'; gameSnapshotSha256?: string } |
  { context: 'PERSONAL'; status: 'CORROBORATED'; sourceKind: 'WIKIDATA'; wikidata: {
    entityId: string; countryEntityId: string; property: 'P27'; statementId: string;
    citizenshipPair: [string, string]; primaryCountryCode: string;
    corroboration: 'EXACT_EA_ID_DAY_DOB_PRIOR_PERSONAL_CROSSWALK';
    identityEvidenceSha256: string; selectionSha256: string; querySha256: string; countryMappingQuerySha256: string; queryObservedAt: string;
  } }
)

// Personal citizenship is independent of EA sporting nationality and squad membership.
// It can be presented in either catalogue context without rewriting either source.
export function nationalityEvidenceApplies(row: NationalityEvidence, context: 'GAME' | 'REAL'): boolean {
  return row.context === context || (row.context === 'PERSONAL' && row.sourceKind === 'WIKIDATA' && row.status === 'CORROBORATED')
}

function validWikidata(row: Extract<NationalityEvidence, { sourceKind: 'WIKIDATA' }>): boolean {
  const w = row.wikidata
  return row.context === 'PERSONAL' && row.status === 'CORROBORATED' && !!w &&
    /^Q[1-9]\d*$/.test(w.entityId) && /^Q[1-9]\d*$/.test(w.countryEntityId) && w.property === 'P27' &&
    row.sourceUrl === `https://www.wikidata.org/wiki/${w.entityId}` &&
    typeof w.statementId === 'string' && w.statementId.slice(0, w.entityId.length + 1).toUpperCase() === w.entityId + '$' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(w.statementId.slice(w.entityId.length + 1)) &&
    w.corroboration === 'EXACT_EA_ID_DAY_DOB_PRIOR_PERSONAL_CROSSWALK' &&
    [w.identityEvidenceSha256, w.selectionSha256, w.querySha256, w.countryMappingQuerySha256].every(s => /^[a-f0-9]{64}$/.test(s)) &&
    Number.isFinite(Date.parse(w.queryObservedAt)) && Array.isArray(w.citizenshipPair) && w.citizenshipPair.length === 2 &&
    new Set(w.citizenshipPair).size === 2 && w.citizenshipPair.every(c => getCountryFlag(c)?.code === c) &&
    w.citizenshipPair.includes(row.countryCode) && w.citizenshipPair.includes(w.primaryCountryCode) && w.primaryCountryCode !== row.countryCode
}

// Optional, deployment-versioned evidence. No such artifact is currently
// published: absence never authorizes guessing citizenship from team membership.
// Publishing evidence requires separate data admission, not a page read.
export function readNationalityEvidence(): readonly NationalityEvidence[] {
  const directory = 'private/nationality-evidence/'
  let raw: Buffer
  try { raw = fs.readFileSync(directory + 'binding.json') } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  if (raw.length > 256) throw Error('NATIONALITY_EVIDENCE_BINDING')
  const binding = JSON.parse(raw.toString()) as { sha256: string }
  if (!/^[a-f0-9]{64}$/.test(binding.sha256)) throw Error('NATIONALITY_EVIDENCE_BINDING')
  const bytes = fs.readFileSync(directory + binding.sha256 + '.json')
  if (bytes.length > 4_000_000 || createHash('sha256').update(bytes).digest('hex') !== binding.sha256) throw Error('NATIONALITY_EVIDENCE_HASH')
  const data = JSON.parse(bytes.toString()) as { schemaVersion: number; records: NationalityEvidence[] }
  if (data.schemaVersion !== 1 || !Array.isArray(data.records) || data.records.length > 10000) throw Error('NATIONALITY_EVIDENCE_FORMAT')
  const personalOwners = new Set<string>()
  const personalEaIds = new Set<string>()
  const personalEntities = new Set<string>()
  for (const row of data.records) {
    if (!row.playerId || !/^[1-9]\d*$/.test(row.eaId) || !/^\d{4}-\d{2}-\d{2}$/.test(row.birthDate) ||
        !['GAME', 'REAL', 'PERSONAL'].includes(row.context) || row.kind !== 'CITIZENSHIP' ||
        (row.sourceKind === 'WIKIDATA' ? row.status !== 'CORROBORATED' : row.status !== 'VERIFIED') ||
        !/^[A-Z]{2}(?:-[A-Z]{3})?$/.test(row.countryCode) || getCountryFlag(row.countryCode)?.code !== row.countryCode ||
        !/^https:\/\//.test(row.sourceUrl) || !/^[a-f0-9]{64}$/.test(row.sourceSha256) || !Number.isFinite(Date.parse(row.observedAt)))
      throw Error('NATIONALITY_EVIDENCE_PROVENANCE')
    if (row.sourceKind === 'WIKIDATA') {
      if (!validWikidata(row)) throw Error('NATIONALITY_EVIDENCE_WIKIDATA')
      if (personalOwners.has(row.playerId) || personalEaIds.has(row.eaId) || personalEntities.has(row.wikidata.entityId)) throw Error('NATIONALITY_EVIDENCE_DUPLICATE_PERSON')
      personalOwners.add(row.playerId); personalEaIds.add(row.eaId); personalEntities.add(row.wikidata.entityId)
    } else if (row.context === 'GAME' ? row.sourceKind !== 'EA_SQUADS' || row.gameSnapshotSha256 !== selectedEaCatalog()?.sourceSha256
      : row.context !== 'REAL' || row.sourceKind !== 'OFFICIAL_CITIZENSHIP') throw Error('NATIONALITY_EVIDENCE_CONTEXT')
  }
  return data.records
}

export function provenAdditionalNationalities(records: readonly NationalityEvidence[], identities: readonly Identity[], context: 'GAME' | 'REAL'): NationalityMember[] {
  const owners = new Map(identities.map(row => [row.id, row]))
  return records.flatMap(row => {
    const owner = owners.get(row.playerId)
    if (!nationalityEvidenceApplies(row, context) || owner?.externalId !== row.eaId || owner.dateOfBirth?.toISOString().slice(0, 10) !== row.birthDate) return []
    // The canonical Real row may have no primary nationality. Both countries
    // are explicit P27 claims in this admitted pair; neither is inferred from EA.
    const codes = row.sourceKind === 'WIKIDATA'
      ? [row.wikidata.primaryCountryCode, ...row.wikidata.citizenshipPair.filter(code => code !== row.wikidata.primaryCountryCode)]
      : [row.countryCode]
    return codes.map(nationality => ({ id: row.playerId, nationality }))
  })
}

// The profile already supplies its identity; this projection performs no SQL.
// National-team membership and birthplace are never citizenship evidence.
export function profileNationalityCodes(identity: { id: string; eaId?: string | null; dateOfBirth?: string | null }, context: 'GAME' | 'REAL'): string[] {
  return profileNationalityPresentation(identity, context).codes
}

export function profileNationalityPresentation(identity: { id: string; eaId?: string | null; dateOfBirth?: string | null }, context: 'GAME' | 'REAL'): { codes: string[]; sources: Record<string, string> } {
  if (!identity.eaId || !identity.dateOfBirth) return { codes: [], sources: {} }
  const dateOfBirth = new Date(identity.dateOfBirth)
  if (!Number.isFinite(dateOfBirth.getTime())) return { codes: [], sources: {} }
  const records = readNationalityEvidence()
  const codes = [...new Set(provenAdditionalNationalities(records,
    [{ id: identity.id, externalId: identity.eaId, dateOfBirth }], context).map(row => row.nationality).filter((country): country is string => !!country))]
  const sources = Object.fromEntries(records.flatMap(row => row.playerId === identity.id && row.eaId === identity.eaId &&
    row.birthDate === dateOfBirth.toISOString().slice(0, 10) && nationalityEvidenceApplies(row, context) && row.sourceKind === 'WIKIDATA'
    ? row.wikidata.citizenshipPair.filter(code => codes.includes(code)).map(code => [code, 'Wikidata']) : []))
  return { codes, sources }
}
