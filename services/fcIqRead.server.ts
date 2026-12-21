import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { decodeFcIq, fcIqMatchingCodes, fcIqView, type FcIqFilterLevel, type FcIqView } from '../lib/fcIq'
import { selectedEaCatalog, selectedEaPlayer } from '../lib/selectedEaCatalog.server'
type Entry = { eaId: string; birthDate: string; codes: number[]; identityException?: { canonicalBirthDate: string; sourceBirthDate: string; evidenceRef: string } }
let cached: { key: string; rows: Map<string, Entry> } | undefined
export function fcIqEnabled() {
  return process.env.FUTSCOUT_FCIQ_ENABLED === '1' && process.env.FUTSCOUT_FCIQ_EVIDENCE_CONTEXT_CONFIRMED === '1'
}
function entries() {
  if (!fcIqEnabled()) return new Map<string, Entry>()
  const file = process.env.FUTSCOUT_FCIQ_FILE ?? path.resolve(process.cwd(), 'private/fciq/roles1199.json'), hash = process.env.FUTSCOUT_FCIQ_SHA256
  if (!file || !path.isAbsolute(file) || !/^[a-f0-9]{64}$/.test(hash ?? '')) throw Error('FC_IQ_ARTIFACT_BINDING_REQUIRED')
  const key = file + ':' + hash
  if (cached?.key === key) return cached.rows
  const stat = fs.statSync(file)
  if (!stat.isFile() || stat.size > 8 * 1024 * 1024) throw Error('FC_IQ_ARTIFACT_SIZE')
  const bytes = fs.readFileSync(file)
  if (bytes.length > 8 * 1024 * 1024 || createHash('sha256').update(bytes).digest('hex') !== hash) throw Error('FC_IQ_ARTIFACT_HASH')
  const data = JSON.parse(bytes.toString()) as { edition: string; rosterVersion: string; sourceSha256: string; rows: Entry[] }
  if (data.edition !== 'FC27' || data.rosterVersion !== '1199' || data.sourceSha256 !== '1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864' || !Array.isArray(data.rows) || data.rows.length !== 19258) throw Error('FC_IQ_SOURCE_SCOPE')
  const rows = new Map<string, Entry>()
  for (const row of data.rows) {
    if (!/^[1-9]\d{0,11}$/.test(row.eaId) || !/^\d{4}-\d\d-\d\d$/.test(row.birthDate) || rows.has(row.eaId)) throw Error('FC_IQ_IDENTITY')
    const proof = row.identityException
    const day = (value: string) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
    if (proof && (!day(proof.canonicalBirthDate) || proof.sourceBirthDate !== row.birthDate || proof.canonicalBirthDate === row.birthDate || !/^[a-f0-9]{64}$/.test(proof.evidenceRef))) throw Error('FC_IQ_EXCEPTION_INVALID')
    decodeFcIq(row.codes); rows.set(row.eaId, row)
  }
  cached = { key, rows }; return rows
}
function availableEntries() {
  try { return entries() } catch (error) {
    if (error instanceof Error && (/^FC_IQ_/.test(error.message) || 'code' in error && ['ENOENT','EACCES'].includes(String(error.code)))) return new Map<string, Entry>()
    throw error
  }
}
export function readFcIq(player: { id?: string; externalId?: string | null; dateOfBirth?: Date | null }, context: 'GAME' | 'REAL' = 'GAME'): FcIqView | undefined {
  if (context !== 'GAME') return undefined
  const unavailable: FcIqView = { status: 'UNAVAILABLE', roles: [], unresolved: [] }
  if (!fcIqEnabled() || !player.externalId || !player.dateOfBirth || !Number.isFinite(player.dateOfBirth.getTime())) return unavailable
  const selection = selectedEaPlayer(player)
  if (selection) {
    if (!selection.roles) return unavailable
    const view = fcIqView(selection.roles)
    return { ...view, roles: view.roles.map(role => ({ ...role, rosterVersion: selection.lastVersion, evidence: 'NATIVE_ROSTER_CODE' })) }
  }
  const row = availableEntries().get(player.externalId)
  if (!row) return unavailable
  const birth = player.dateOfBirth.toISOString().slice(0,10)
  if (row.birthDate !== birth && row.identityException?.canonicalBirthDate !== birth) return { status: 'WITHHELD_CONFLICT', roles: [], unresolved: [] }
  return fcIqView(row.codes)
}
export function fcIqFilterIds(code: number, context: 'GAME' | 'REAL', level?: FcIqFilterLevel) {
  if ((!level && context !== 'GAME') || !fcIqEnabled()) return []
  const codes = new Set(fcIqMatchingCodes(code, level))
  const selection = selectedEaCatalog()
  const previous = [...availableEntries().values()]
    .filter(row => !selection?.players[row.eaId] && row.codes.some(code => codes.has(code))).map(row => row.eaId)
  // A historical Game player can still be active in the Real catalog.
  return previous.concat(Object.entries(selection?.players ?? {})
    .filter(([, row]) => (context === 'REAL' || row.available) && row.roles?.some(code => codes.has(code)))
    .map(([eaId]) => eaId))
}
