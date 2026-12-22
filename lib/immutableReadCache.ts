/** Cache validated, immutable payloads only. The caller owns selection and freshness. */
export function immutableReadCache<T>(limit: number) {
  const entries = new Map<string, T>()
  return async (key: string, read: () => Promise<T | null>) => {
    const existing = entries.get(key)
    if (existing !== undefined) {
      entries.delete(key)
      entries.set(key, existing)
      return existing
    }
    // A transaction's uncommitted view must never be shared as an in-flight promise.
    const value = await read()
    if (value !== null) {
      if (entries.size >= limit) entries.delete(entries.keys().next().value!)
      entries.set(key, value)
    }
    return value
  }
}
