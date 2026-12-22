// Share reads only while they are in progress. A completed read is never reused
// after an update, and distinct contexts or filter values keep separate keys.
export function concurrentCatalogueReads<Key, Value>(maxPending: number) {
  const pending = new Map<Key, Promise<Value>>()
  return (key: Key, read: () => Promise<Value>) => {
    const existing = pending.get(key)
    if (existing) return existing
    if (pending.size >= maxPending) return read()

    const result = Promise.resolve().then(read).finally(() => pending.delete(key))
    pending.set(key, result)
    return result
  }
}
