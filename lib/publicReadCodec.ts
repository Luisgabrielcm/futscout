/** Lossless server-side projection transport. Never use this as a public DTO. */
type Cell = null | boolean | string | number | { t: string; v: Cell | Cell[] }
export function encodePublicRead(value: unknown): string {
  const seen = new Set<object>(); let nodes = 0
  function encode(v: unknown, depth = 0): Cell {
    if (++nodes > 200_000 || depth > 64) throw Error('PUBLIC_READ_COMPLEXITY_LIMIT')
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return v
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw Error('PUBLIC_READ_NONFINITE_NUMBER')
      if (Object.is(v, -0)) return { t: 'negative-zero', v: null }
      return v
    }
    if (v === undefined) return { t: 'undefined', v: null }
    if (typeof v === 'bigint') return { t: 'bigint', v: String(v) }
    if (typeof v !== 'object' || seen.has(v)) throw Error('PUBLIC_READ_UNSUPPORTED_VALUE')
    seen.add(v)
    try {
      if (v instanceof Date) return { t: 'date', v: v.toISOString() }
      if (v instanceof Map) return { t: 'map', v: [...v].map(([k, x]) => ({ t: 'entry', v: [encode(k, depth + 1), encode(x, depth + 1)] })) }
      if (v instanceof Set) return { t: 'set', v: [...v].map(x => encode(x, depth + 1)) }
      if (Array.isArray(v)) return { t: 'array', v: v.map(x => encode(x, depth + 1)) }
      if (![Object.prototype, null].includes(Object.getPrototypeOf(v))) throw Error('PUBLIC_READ_UNSUPPORTED_PROTOTYPE')
      return { t: 'object', v: Object.keys(v).sort().map(k => ({ t: 'entry', v: [k, encode((v as Record<string, unknown>)[k], depth + 1)] })) }
    } finally { seen.delete(v) }
  }
  return JSON.stringify(encode(value))
}

export function decodePublicRead<T>(text: string): T {
  let nodes = 0
  function decode(v: Cell, depth = 0): unknown {
    if (++nodes > 200_000 || depth > 64) throw Error('PUBLIC_READ_COMPLEXITY_LIMIT')
    if (v === null || typeof v !== 'object') return v
    if (!('t' in v) || !('v' in v)) throw Error('PUBLIC_READ_INVALID_TRANSPORT')
    const entries = () => {
      if (!Array.isArray(v.v)) throw Error('PUBLIC_READ_INVALID_TRANSPORT')
      return v.v.map(e => {
        if (!e || typeof e !== 'object' || e.t !== 'entry' || !Array.isArray(e.v) || e.v.length !== 2) throw Error('PUBLIC_READ_INVALID_TRANSPORT')
        return [decode(e.v[0], depth + 1), decode(e.v[1], depth + 1)] as [unknown, unknown]
      })
    }
    const list = () => {
      if (!Array.isArray(v.v)) throw Error('PUBLIC_READ_INVALID_TRANSPORT')
      return v.v.map(x => decode(x, depth + 1))
    }
    switch (v.t) {
      case 'undefined': if (v.v === null) return undefined; break
      case 'negative-zero': if (v.v === null) return -0; break
      case 'date': if (typeof v.v === 'string' && new Date(v.v).toISOString() === v.v) return new Date(v.v); break
      case 'bigint': if (typeof v.v === 'string' && /^-?\d+$/.test(v.v)) return BigInt(v.v); break
      case 'array': return list()
      case 'set': return new Set(list())
      case 'map': return new Map(entries())
      case 'object': {
        const pairs = entries()
        if (pairs.some(([k]) => typeof k !== 'string')) break
        return Object.fromEntries(pairs)
      }
    }
    throw Error('PUBLIC_READ_INVALID_TRANSPORT')
  }
  return decode(JSON.parse(text)) as T
}
