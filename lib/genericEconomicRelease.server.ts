import "server-only"
import { createHash } from "node:crypto"
import { brotliDecompressSync, gunzipSync } from "node:zlib"
import { validGenericEconomicRelease, type GenericEconomicEnvironment } from "./genericEconomicPublication"
import type { GenericEconomicRelease } from "./genericEconomicTypes"

let cache: { encoded: string; hash: string; release: GenericEconomicRelease } | undefined

/** Private configuration only. No local files, network requests, public fallbacks or secret logging. */
export function readGenericEconomicRelease(env: GenericEconomicEnvironment = {}): GenericEconomicRelease | undefined {
  if (env.GENERIC_ECONOMICS_READ_ENABLED !== "1") return undefined
  const brotli = !!env.GENERIC_ECONOMICS_RELEASE_BROTLI_BASE64
  // Ambiguous configuration must not silently select a different package.
  if (brotli && env.GENERIC_ECONOMICS_RELEASE_GZIP_BASE64) return undefined
  const encoded = brotli ? env.GENERIC_ECONOMICS_RELEASE_BROTLI_BASE64 : env.GENERIC_ECONOMICS_RELEASE_GZIP_BASE64
  const hash = brotli ? env.GENERIC_ECONOMICS_RELEASE_BROTLI_SHA256 : env.GENERIC_ECONOMICS_RELEASE_GZIP_SHA256
  if (!encoded || encoded.length > 131072 || encoded.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || !hash || !/^[a-f0-9]{64}$/.test(hash)) return undefined
  if (cache?.encoded === encoded && cache.hash === hash) return cache.release
  try {
    const compressed = Buffer.from(encoded, "base64")
    if (compressed.toString("base64") !== encoded || createHash("sha256").update(compressed).digest("hex") !== hash) return undefined
    const decompress = brotli ? brotliDecompressSync : gunzipSync
    const release: unknown = JSON.parse(decompress(compressed, { maxOutputLength: 1048576 }).toString("utf8"))
    if (!validGenericEconomicRelease(release)) return undefined
    cache = { encoded, hash, release }
    return release
  } catch {
    return undefined
  }
}
