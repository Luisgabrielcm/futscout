import { createHash } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import { decodePublicRead, encodePublicRead } from './publicReadCodec'
import {createPublicReadDecodedCache} from './publicReadDecodedCache'

export type PublicReadRevision = { token: string; namespace: string; sources: string; build: string; day: string; basis?: string }
export type PublicReadRecord = { payload: string; digest: string; validUntil: string }
const decodedRecord=createPublicReadDecodedCache()
export const publicReadHash = (value: string) => createHash('sha256').update(value).digest('hex')
export function publicReadRevision(namespace: string, sources: unknown, build: string, now: Date): PublicReadRevision {
  const day = now.toISOString().slice(0, 10), serialized = encodePublicRead(sources)
  return { namespace, sources: serialized, build, day, token: publicReadHash(encodePublicRead(['public-read-v2', namespace, serialized, build, day])) }
}
export function publicReadRecord<T>(value: T, now: Date, deadline?: Date): PublicReadRecord {
  let payload = encodePublicRead(value)
  if (Buffer.byteLength(payload)>1_800_000) throw Error('PUBLIC_READ_PAYLOAD_OVERSIZED')
  if (Buffer.byteLength(payload)>=4096) {
    const compressed='gzip-v1:'+gzipSync(payload,{level:3}).toString('base64')
    if (compressed.length<payload.length*.85) payload=compressed
  }
  const midnight = new Date(now); midnight.setUTCHours(24, 0, 0, 0)
  const validUntil=new Date(Math.min(midnight.getTime(), deadline?.getTime() ?? Infinity)).toISOString()
  return { payload, digest: publicReadHash(JSON.stringify([payload,validUntil])), validUntil }
}
export function publicReadValue<T>(record: PublicReadRecord, now: Date): { value: T } | null {
  if (publicReadHash(JSON.stringify([record.payload,record.validUntil])) !== record.digest) throw Error('PUBLIC_READ_INTEGRITY_FAILED')
  const until = Date.parse(record.validUntil)
  if (!Number.isFinite(until)) throw Error('PUBLIC_READ_VALIDITY_INVALID')
  if (now.getTime()>=until) return null
  if (Buffer.byteLength(record.payload)>1_800_000) throw Error('PUBLIC_READ_PAYLOAD_OVERSIZED')
  return {value:decodedRecord<T>(record.digest,()=>{
    const payload=record.payload.startsWith('gzip-v1:')
      ? gunzipSync(Buffer.from(record.payload.slice(8),'base64'),{maxOutputLength:1_800_000}).toString('utf8') : record.payload
    return {value:decodePublicRead<T>(payload),bytes:Buffer.byteLength(payload)}
  })}
}
class UncachedProjection<T> extends Error {
  constructor(readonly value: T) { super('PUBLIC_READ_NOT_STORED') }
}

/** Dependency injection keeps cache/platform behavior testable without provider calls. */
export function createPublicProjectionReader(deps: {
  revision: () => Promise<PublicReadRevision | null>
  freshRevision?: () => Promise<PublicReadRevision | null>
  shared: (key: string, fill: () => Promise<PublicReadRecord>) => Promise<PublicReadRecord>
  stored: (revision: string, kind: string, input: string) => Promise<PublicReadRecord | null>
  now: () => Date
  cacheable?: () => boolean
  observeExpiry?: (date: Date) => void
  maxBytes?: number
}) {
  return async function read<T>(kind: string, args: unknown, compute: () => Promise<T>, deadline?: (value: T) => Date | undefined): Promise<T> {
    const revision = await deps.revision()
    if (!revision) return compute()
    if (!/^[a-z][a-z0-9:-]{0,79}$/.test(kind)) throw Error('PUBLIC_READ_KIND_INVALID')
    const input = publicReadHash(encodePublicRead(args)), key = `${revision.token}:${kind}:${input}`
    let result: PublicReadRecord
    try { result = await deps.shared(key, async () => {
      const existing = await deps.stored(revision.token, kind, input)
      if (existing && publicReadValue(existing, deps.now())) return existing
      const value = await compute()
      const expires=deadline?.(value)
      if(expires)deps.observeExpiry?.(expires)
      const after = await (deps.freshRevision ?? deps.revision)()
      if (after?.token !== (revision.basis ?? revision.token)) throw Error('PUBLIC_READ_SOURCE_CHANGED')
      if (deps.cacheable && !deps.cacheable()) throw new UncachedProjection(value)
      let record: PublicReadRecord
      try { record = publicReadRecord(value, deps.now(), expires) }
      catch { throw new UncachedProjection(value) }
      if (Date.parse(record.validUntil) <= deps.now().getTime()) throw new UncachedProjection(value)
      if (Buffer.byteLength(JSON.stringify(record)) > (deps.maxBytes ?? 1_800_000)) throw new UncachedProjection(value)
      return record
    }) } catch (error) {
      if (error instanceof UncachedProjection) return error.value as T
      throw error
    }
    const value = publicReadValue<T>(result, deps.now())
    if(value){deps.observeExpiry?.(new Date(result.validUntil));return value.value}
    const uncached=await compute(),expires=deadline?.(uncached)
    if(expires)deps.observeExpiry?.(expires)
    return uncached
  }
}
