import { AsyncLocalStorage } from 'node:async_hooks'

/** Authentication certificates only, inside one source-bookended public read.
 * Never cache mutable pins, provider bodies or errors across requests. */
export function createPublicRootProofMemo() {
  const scope = new AsyncLocalStorage<Map<string, Promise<unknown>>>()
  async function read<T>(key: string, work: () => Promise<T>, valid: (value: T) => boolean = () => true): Promise<T> {
    const entries = scope.getStore()
    if (!entries) return work()
    let pending = entries.get(key) as Promise<T> | undefined
    const fresh = !pending
    if (!pending) {
      if (entries.size >= 8) return work()
      pending = Promise.resolve().then(work)
      entries.set(key, pending)
    }
    try {
      const value = await pending
      if (!valid(value)) {
        if (entries.get(key) === pending) entries.delete(key)
        if (fresh) throw Error('PUBLIC_ROOT_PROOF_EXPIRED')
        return read(key, work, valid)
      }
      return value
    } catch (error) { if (entries.get(key) === pending) entries.delete(key); throw error }
  }
  return {
    run<T>(work: () => T): T { return scope.getStore() ? work() : scope.run(new Map(), work) },
    read,
  }
}
