import 'server-only'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { decodeFcIq, type FcIqRole } from '../lib/fcIq'
type Entry = { eaId: string; birthDate: string; codes: number[] }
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
    decodeFcIq(row.codes); rows.set(row.eaId, row)
  }
  cached = { key, rows }; return rows
}
export function readFcIq(player: { externalId?: string | null; dateOfBirth?: Date | null }, context: 'GAME' | 'REAL' = 'GAME'): { roles: FcIqRole[]; unresolved: number[] } | undefined {
  if (context !== 'GAME' || !fcIqEnabled() || !player.externalId || !player.dateOfBirth) return undefined
  const row = entries().get(player.externalId)
  return row && row.birthDate === player.dateOfBirth.toISOString().slice(0, 10) ? decodeFcIq(row.codes) : undefined
}
export function fcIqFilterIds(code: number, context: 'GAME' | 'REAL') {
  if (context !== 'GAME' || !fcIqEnabled()) return []
  return [...entries().values()].filter(row => decodeFcIq(row.codes).roles.some(role => role.code === code)).map(row => row.eaId)
}
