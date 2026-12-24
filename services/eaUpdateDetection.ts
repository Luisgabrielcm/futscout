import fs from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'

export type LocalFileSignal = { status: 'FIRST_OBSERVATION_REQUIRES_BASELINE' | 'CHANGED_REQUIRES_EXPORT' | 'UNCHANGED_HASH' | 'UNSTABLE_FILE'; sha256: string | null; bytes: number; mtimeMs: number }
/** A file modification time is never interpreted as a roster update date. */
export async function inspectLocalEaFile(file: string, previousHash: string | null, now = Date.now(), maxBytes = 64 * 1024 * 1024): Promise<LocalFileSignal> {
  const before = await fs.lstat(file)
  if (!before.isFile() || before.isSymbolicLink() || before.size > maxBytes) throw Error('EA_TRACKING_FILE_TYPE_OR_SIZE_REJECTED')
  if (now - before.mtimeMs < 1500) return { status: 'UNSTABLE_FILE', sha256: null, bytes: before.size, mtimeMs: before.mtimeMs }
  const hash = createHash('sha256'); let bytes = 0
  for await (const chunk of createReadStream(file)) { bytes += chunk.length; if (bytes > maxBytes) throw Error('EA_TRACKING_FILE_LIMIT'); hash.update(chunk) }
  const after = await fs.lstat(file)
  if (before.size !== after.size || before.mtimeMs !== after.mtimeMs || bytes !== after.size) return { status: 'UNSTABLE_FILE', sha256: null, bytes, mtimeMs: after.mtimeMs }
  const sha256 = hash.digest('hex')
  return { status: previousHash===null?'FIRST_OBSERVATION_REQUIRES_BASELINE':sha256 === previousHash ? 'UNCHANGED_HASH' : 'CHANGED_REQUIRES_EXPORT', sha256, bytes, mtimeMs: after.mtimeMs }
}
export type OfficialProbeSpec = { url: string; authorizedExactUrl: string; officialEvidenceRef: string }
export type OfficialProbeState = { etag?: string | null; lastModified?: string | null; sha256?: string | null; nextCheckAt?: string | null }
/** Optional metadata-only probe, called by the local worker, never a web request. */
export async function probeOfficialEaUpdate(spec: OfficialProbeSpec, previous: OfficialProbeState,
  fetcher: typeof fetch = fetch, now = new Date()) {
  const url = new URL(spec.url)
  if (spec.url !== spec.authorizedExactUrl || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      !/^[a-f0-9]{64}$/.test(spec.officialEvidenceRef) || !['ea.com', 'easports.com'].some(host => url.hostname === host || url.hostname.endsWith('.' + host))) throw Error('EA_TRACKING_OFFICIAL_SOURCE_NOT_AUTHORIZED')
  if (previous.nextCheckAt && now.toISOString() < previous.nextCheckAt) return { ...previous, status: 'DEFERRED' as const, requests: 0 }
  const response = await fetcher(url, { redirect: 'manual', signal: AbortSignal.timeout(10000),
    headers: { ...(previous.etag ? { 'If-None-Match': previous.etag } : {}), ...(previous.lastModified ? { 'If-Modified-Since': previous.lastModified } : {}) } })
  const deferred = new Date(now.getTime() + 60 * 60 * 1000).toISOString()
  if (response.status === 429) { await response.body?.cancel(); return { status: 'RATE_LIMITED_STOP' as const, nextCheckAt: deferred, requests: 1 } }
  if (response.status === 304) return { ...previous, status: 'UNCHANGED_HTTP' as const, nextCheckAt: deferred, requests: 1 }
  if (response.status !== 200 || !response.body) { await response.body?.cancel(); throw Error('EA_TRACKING_OFFICIAL_HTTP_STOP') }
  const limit = 512 * 1024, declared = response.headers.get('content-length')
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > limit)) { await response.body.cancel(); throw Error('EA_TRACKING_METADATA_LIMIT') }
  const reader = response.body.getReader(), hash = createHash('sha256'); let bytes = 0
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; if (bytes > limit) throw Error('EA_TRACKING_METADATA_LIMIT'); hash.update(value) } }
  catch (e) { await reader.cancel(); throw e }
  finally { reader.releaseLock() }
  const sha256 = hash.digest('hex')
  return { status: sha256 === previous.sha256 ? 'UNCHANGED_HASH' as const : 'METADATA_CHANGED_ACQUISITION_SEPARATE' as const,
    sha256, etag: response.headers.get('etag'), lastModified: response.headers.get('last-modified'), nextCheckAt: deferred, bytes, requests: 1 }
}
