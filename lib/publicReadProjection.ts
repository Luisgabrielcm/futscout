import { createHash } from 'node:crypto'
import { decodePublicRead, encodePublicRead } from './publicReadCodec'

export type PublicReadRevision = { token: string; namespace: string; sources: string; build: string; day: string; basis?: string }
export type PublicReadRecord = { payload: string; digest: string; validUntil: string }
export const publicReadHash = (value: string) => createHash('sha256').update(value).digest('hex')
export function publicReadRevision(namespace: string, sources: unknown, build: string, now: Date): PublicReadRevision {
  const day = now.toISOString().slice(0, 10), serialized = encodePublicRead(sources)
  return { namespace, sources: serialized, build, day, token: publicReadHash(encodePublicRead(['public-read-v1', namespace, serialized, build, day])) }
}
export function publicReadRecord<T>(value: T, now: Date, deadline?: Date): PublicReadRecord {
  const payload = encodePublicRead(value)
  const midnight = new Date(now); midnight.setUTCHours(24, 0, 0, 0)
  return { payload, digest: publicReadHash(payload), validUntil: new Date(Math.min(midnight.getTime(), deadline?.getTime() ?? Infinity)).toISOString() }
}
export function publicReadValue<T>(record: PublicReadRecord, now: Date): { value: T } | null {
  if (publicReadHash(record.payload) !== record.digest) throw Error('PUBLIC_READ_INTEGRITY_FAILED')
  const until = Date.parse(record.validUntil)
  if (!Number.isFinite(until)) throw Error('PUBLIC_READ_VALIDITY_INVALID')
  return now.getTime() >= until ? null : { value: decodePublicRead<T>(record.payload) }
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
      const after = await (deps.freshRevision ?? deps.revision)()
      if (after?.token !== (revision.basis ?? revision.token)) throw Error('PUBLIC_READ_SOURCE_CHANGED')
      if (deps.cacheable && !deps.cacheable()) throw new UncachedProjection(value)
      let record: PublicReadRecord
      try { record = publicReadRecord(value, deps.now(), deadline?.(value)) }
      catch { throw new UncachedProjection(value) }
      if (Date.parse(record.validUntil) <= deps.now().getTime()) throw new UncachedProjection(value)
      if (Buffer.byteLength(JSON.stringify(record)) > (deps.maxBytes ?? 1_800_000)) throw new UncachedProjection(value)
      return record
    }) } catch (error) {
      if (error instanceof UncachedProjection) return error.value as T
      throw error
    }
    const value = publicReadValue<T>(result, deps.now())
    return value ? value.value : compute()
  }
}
