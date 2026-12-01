import "server-only"
import { createHash } from "node:crypto"
import { brotliDecompressSync } from "node:zlib"
import { genericGameWage, genericGameWageHash, validGenericGameWageRelease,
  type GenericGameWageBinding, type GenericGameWageRelease } from "./genericGameWage"

type Environment = Readonly<Record<string, string | undefined>>
let cache: { encoded: string; transport: string; release: GenericGameWageRelease } | undefined

/** Private deployment configuration, disabled by default. Never read local artifacts or contact a provider. */
export function readGenericGameWageRelease(env: Environment = {}): GenericGameWageRelease | undefined {
  if (env.GENERIC_GAME_WAGE_READ_ENABLED !== "1" ||
      !(env.VERCEL_ENV === "production" ? env.GENERIC_GAME_WAGE_PRODUCTION_ENABLED === "1" :
        env.VERCEL_ENV === "preview" && env.GENERIC_GAME_WAGE_PREVIEW_ENABLED === "1")) return undefined
  const encoded = env.GENERIC_GAME_WAGE_BROTLI_BASE64, transport = env.GENERIC_GAME_WAGE_BROTLI_SHA256
  if (!encoded || encoded.length > 65536 || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) ||
      !transport || !/^[a-f0-9]{64}$/.test(transport)) return undefined
  try {
    let release: GenericGameWageRelease
    if (cache?.encoded === encoded && cache.transport === transport) release = cache.release
    else {
      const compressed = Buffer.from(encoded, "base64")
      if (compressed.toString("base64") !== encoded || createHash("sha256").update(compressed).digest("hex") !== transport) return undefined
      const candidate: unknown = JSON.parse(brotliDecompressSync(compressed, { maxOutputLength: 131072 }).toString("utf8"))
      if (!validGenericGameWageRelease(candidate)) return undefined
      release = candidate
      cache = { encoded, transport, release }
    }
    if (genericGameWageHash(release) !== env.GENERIC_GAME_WAGE_BATCH_SHA256 ||
        genericGameWageHash(release.rows.map(r => r.eaId).sort()) !== env.GENERIC_GAME_WAGE_IDS_SHA256) return undefined
    return release
  } catch { return undefined }
}

export function readGenericGameWage(player: GenericGameWageBinding, context: "GAME" | "REAL" = "GAME", env: Environment = process.env) {
  return genericGameWage(player, context, readGenericGameWageRelease(env))
}
