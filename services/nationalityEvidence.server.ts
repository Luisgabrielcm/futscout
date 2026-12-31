import 'server-only'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { getCountryFlag } from '../lib/countryFlags'
import type { NationalityMember } from '../lib/nationalityMembership'
import { selectedEaCatalog } from '../lib/selectedEaCatalog.server'

type Identity = { id: string; externalId: string | null; dateOfBirth: Date | null }
type EvidenceBase = { playerId: string; eaId: string; birthDate: string; countryCode: string;
  kind: 'CITIZENSHIP'; sourceUrl: string; sourceSha256: string; observedAt: string }
export type ReviewedPersonalProof = {
  version: 2; reviewManifestSha256: string; retainedQuarantineSha256: string; asOf: string;
  identity: { kind: 'NAMED_QUERY' | 'REGIONAL_QUERY' | 'PRIOR_EXTERNAL_ID'; artifactSha256: string;
    matchedEntityIds: string[]; exactBirthDate: string; querySha256?: string; externalId?: string;
    externalIdentifiers?: { property: string; value: string }[];
    birthObservations: { time: string; precision: number }[] };
  claims: { countryEntityId: string; countryCode: string; statementId: string; rank: string; snaktype: string;
    qualifiers: Record<string, { snaktype: string; datavalue?: { value: unknown } }[]> }[];
  countryMappings: { countryEntityId: string; countryCode: string; querySha256: string; responseSha256: string }[];
}
export type NationalityEvidence = EvidenceBase & (
  { context: 'GAME' | 'REAL'; status: 'VERIFIED'; sourceKind: 'EA_SQUADS' | 'OFFICIAL_CITIZENSHIP'; gameSnapshotSha256?: string } |
  { context: 'PERSONAL'; status: 'CORROBORATED'; sourceKind: 'WIKIDATA'; wikidata: {
    entityId: string; countryEntityId: string; property: 'P27'; statementId: string;
    citizenshipPair: [string, string]; primaryCountryCode: string;
    corroboration: 'EXACT_EA_ID_DAY_DOB_PRIOR_PERSONAL_CROSSWALK' | 'REVIEWED_CACHED_PERSONAL_PROOF_V2';
    identityEvidenceSha256: string; selectionSha256: string; querySha256?: string; countryMappingQuerySha256: string; queryObservedAt: string;
    review?: ReviewedPersonalProof;
  } }
)

// Personal citizenship is independent of EA sporting nationality and squad membership.
// It can be presented in either catalogue context without rewriting either source.
export function nationalityEvidenceApplies(row: NationalityEvidence, context: 'GAME' | 'REAL'): boolean {
  return row.context === context || (row.context === 'PERSONAL' && row.sourceKind === 'WIKIDATA' && row.status === 'CORROBORATED')
}

const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const qid = (value: unknown): value is string => typeof value === 'string' && /^Q[1-9]\d*$/.test(value)
function statement(value: string, entity: string): boolean {
  return typeof value === 'string' && value.slice(0, entity.length + 1).toUpperCase() === entity + '$' &&
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value.slice(entity.length + 1))
}
function latestStart(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  const v = value as {time?: string; precision?: number; before?: number; after?: number; calendarmodel?: string}
  const m = /^\+(\d{4})-(\d{2})-(\d{2})T/.exec(v.time ?? '')
  if (!m || v.before || v.after || v.calendarmodel !== 'http://www.wikidata.org/entity/Q1985727') return null
  const [, year, month, day] = m
  if (v.precision === 9) return `${year}-12-31`
  if (v.precision === 10 && +month >= 1 && +month <= 12) return `${year}-${month}-${new Date(Date.UTC(+year, +month, 0)).getUTCDate()}`
  if (v.precision !== 11 || +month < 1 || +month > 12 || +day < 1 || +day > 31) return null
  const date = `${year}-${month}-${day}`
  return new Date(date + 'T00:00:00Z').toISOString().slice(0, 10) === date ? date : null
}
function validReviewedProof(row: Extract<NationalityEvidence, { sourceKind: 'WIKIDATA' }>): boolean {
  const w = row.wikidata, r = w.review, i = r?.identity
  if (!r || r.version !== 2 || !sha256(r.reviewManifestSha256) || !sha256(r.retainedQuarantineSha256) ||
    !Number.isFinite(Date.parse(r.asOf)) || r.asOf !== w.queryObservedAt || !i ||
    !sha256(i.artifactSha256) || i.artifactSha256 !== w.identityEvidenceSha256 || i.exactBirthDate !== row.birthDate ||
    !Array.isArray(i.matchedEntityIds) || i.matchedEntityIds.length !== 1 || i.matchedEntityIds[0] !== w.entityId) return false
  if (i.kind === 'NAMED_QUERY' || i.kind === 'REGIONAL_QUERY') {
    if (!sha256(i.querySha256) || w.querySha256 !== i.querySha256) return false
  } else if (i.kind === 'PRIOR_EXTERNAL_ID') {
    if (w.querySha256 !== undefined || i.querySha256 !== undefined || !/^[1-9]\d*$/.test(i.externalId ?? '') ||
      !Array.isArray(i.externalIdentifiers) || i.externalIdentifiers.length !== 1 ||
      i.externalIdentifiers[0].property !== 'P2446' || i.externalIdentifiers[0].value !== i.externalId) return false
  } else return false
  if (!Array.isArray(i.birthObservations) || !i.birthObservations.length || i.birthObservations.length > 16) return false
  let exact = false
  for (const b of i.birthObservations) {
    const m = /^\+(\d{4})-(\d{2})-(\d{2})T/.exec(b.time ?? '')
    if (!m || ![9, 10, 11].includes(b.precision) || m[1] !== row.birthDate.slice(0, 4) ||
      (b.precision >= 10 && m[2] !== row.birthDate.slice(5, 7)) ||
      (b.precision === 11 && m[3] !== row.birthDate.slice(8, 10))) return false
    if (b.precision === 11) exact = true
  }
  if (!exact || !Array.isArray(r.claims) || r.claims.length < 2 || r.claims.length > 8 ||
    !Array.isArray(r.countryMappings) || r.countryMappings.length !== 2) return false
  const countryEntities = new Set<string>(), countries = new Set<string>()
  for (const c of r.claims) {
    if (!qid(c.countryEntityId) || !statement(c.statementId, w.entityId) || !w.citizenshipPair.includes(c.countryCode) ||
      !['normal', 'preferred'].includes(c.rank) || c.snaktype !== 'value' || !c.qualifiers ||
      typeof c.qualifiers !== 'object' || Array.isArray(c.qualifiers)) return false
    countryEntities.add(c.countryEntityId); countries.add(c.countryCode)
    if (Object.keys(c.qualifiers).some(k => !['P580', 'P828', 'P2096'].includes(k))) return false
    for (const [key, values] of Object.entries(c.qualifiers)) {
      if (!Array.isArray(values) || !values.length || values.some(v => v.snaktype !== 'value' || !v.datavalue)) return false
      for (const v of values) {
        if (key === 'P580') { const start = latestStart(v.datavalue!.value); if (!start || start > r.asOf.slice(0, 10)) return false }
        if (key === 'P828' && !qid((v.datavalue!.value as {id?: string})?.id)) return false
        if (key === 'P2096' && typeof (v.datavalue!.value as {text?: string})?.text !== 'string') return false
      }
    }
  }
  return countries.size === 2 && countryEntities.size === 2 &&
    new Set(r.countryMappings.map(m => m.countryCode)).size === 2 &&
    new Set(r.countryMappings.map(m => m.countryEntityId)).size === 2 &&
    r.countryMappings.every(m => qid(m.countryEntityId) && w.citizenshipPair.includes(m.countryCode) && sha256(m.querySha256) &&
      sha256(m.responseSha256) && r.claims.some(c => c.countryEntityId === m.countryEntityId && c.countryCode === m.countryCode)) &&
    r.claims.some(c => c.statementId === w.statementId && c.countryEntityId === w.countryEntityId && c.countryCode === row.countryCode) &&
    r.countryMappings.some(m => m.countryEntityId === w.countryEntityId && m.querySha256 === w.countryMappingQuerySha256)
}
function validWikidata(row: Extract<NationalityEvidence, { sourceKind: 'WIKIDATA' }>): boolean {
  const w = row.wikidata
  return row.context === 'PERSONAL' && row.status === 'CORROBORATED' && !!w &&
    /^Q[1-9]\d*$/.test(w.entityId) && /^Q[1-9]\d*$/.test(w.countryEntityId) && w.property === 'P27' &&
    row.sourceUrl === `https://www.wikidata.org/wiki/${w.entityId}` &&
    statement(w.statementId, w.entityId) &&
    [w.identityEvidenceSha256, w.selectionSha256, w.countryMappingQuerySha256].every(sha256) &&
    Number.isFinite(Date.parse(w.queryObservedAt)) && Array.isArray(w.citizenshipPair) && w.citizenshipPair.length === 2 &&
    new Set(w.citizenshipPair).size === 2 && w.citizenshipPair.every(c => getCountryFlag(c)?.code === c) &&
    w.citizenshipPair.includes(row.countryCode) && w.citizenshipPair.includes(w.primaryCountryCode) && w.primaryCountryCode !== row.countryCode &&
    (w.corroboration === 'EXACT_EA_ID_DAY_DOB_PRIOR_PERSONAL_CROSSWALK' ? sha256(w.querySha256) && w.review === undefined :
      w.corroboration === 'REVIEWED_CACHED_PERSONAL_PROOF_V2' && validReviewedProof(row))
}

// Optional, deployment-versioned evidence. Absence never authorizes guessing
// citizenship from team membership.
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
