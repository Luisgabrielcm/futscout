import 'server-only'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { getCountryFlag } from '../lib/countryFlags'
import type { NationalityMember } from '../lib/nationalityMembership'
import { selectedEaCatalog } from '../lib/selectedEaCatalog.server'

type Identity = { id: string; externalId: string | null; dateOfBirth: Date | null }
type Evidence = { playerId: string; eaId: string; birthDate: string; countryCode: string; context: 'GAME' | 'REAL';
  kind: 'CITIZENSHIP'; status: 'VERIFIED'; sourceKind: 'EA_SQUADS' | 'OFFICIAL_CITIZENSHIP';
  gameSnapshotSha256?: string; sourceUrl: string; sourceSha256: string; observedAt: string }

// Optional, deployment-versioned evidence. No such artifact is currently
// published: absence never authorizes guessing citizenship from team membership.
// Publishing evidence requires separate data admission, not a page read.
export function readNationalityEvidence(): readonly Evidence[] {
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
  const data = JSON.parse(bytes.toString()) as { schemaVersion: number; records: Evidence[] }
  if (data.schemaVersion !== 1 || !Array.isArray(data.records) || data.records.length > 10000) throw Error('NATIONALITY_EVIDENCE_FORMAT')
  for (const row of data.records) {
    if (!row.playerId || !/^[1-9]\d*$/.test(row.eaId) || !/^\d{4}-\d{2}-\d{2}$/.test(row.birthDate) ||
        !['GAME', 'REAL'].includes(row.context) || row.kind !== 'CITIZENSHIP' || row.status !== 'VERIFIED' ||
        !/^[A-Z]{2}(?:-[A-Z]{3})?$/.test(row.countryCode) || getCountryFlag(row.countryCode)?.code !== row.countryCode ||
        !/^https:\/\//.test(row.sourceUrl) || !/^[a-f0-9]{64}$/.test(row.sourceSha256) || !Number.isFinite(Date.parse(row.observedAt)))
      throw Error('NATIONALITY_EVIDENCE_PROVENANCE')
    if (row.context === 'GAME' ? row.sourceKind !== 'EA_SQUADS' || row.gameSnapshotSha256 !== selectedEaCatalog()?.sourceSha256
      : row.sourceKind !== 'OFFICIAL_CITIZENSHIP') throw Error('NATIONALITY_EVIDENCE_CONTEXT')
  }
  return data.records
}

export function provenAdditionalNationalities(records: readonly Evidence[], identities: readonly Identity[], context: 'GAME' | 'REAL'): NationalityMember[] {
  const owners = new Map(identities.map(row => [row.id, row]))
  return records.flatMap(row => {
    const owner = owners.get(row.playerId)
    return row.context === context && owner?.externalId === row.eaId && owner.dateOfBirth?.toISOString().slice(0, 10) === row.birthDate
      ? [{ id: row.playerId, nationality: row.countryCode }] : []
  })
}

// The profile already supplies its identity; this projection performs no SQL.
// National-team membership and birthplace are never citizenship evidence.
export function profileNationalityCodes(identity: { id: string; eaId?: string | null; dateOfBirth?: string | null }, context: 'GAME' | 'REAL'): string[] {
  if (!identity.eaId || !identity.dateOfBirth) return []
  const dateOfBirth = new Date(identity.dateOfBirth)
  if (!Number.isFinite(dateOfBirth.getTime())) return []
  return [...new Set(provenAdditionalNationalities(readNationalityEvidence(),
    [{ id: identity.id, externalId: identity.eaId, dateOfBirth }], context).map(row => row.nationality).filter((country): country is string => !!country))]
}
