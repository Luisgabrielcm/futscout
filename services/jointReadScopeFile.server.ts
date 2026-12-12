import "server-only"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { decodeJointReadIds, jointReadIdLimit } from "../lib/jointReadIds"

// Each deployment has one immutable, server-only scope file. Mutable database pins
// are checked separately on every read, including when this file is cached.
let cached: { hash: string; ids: string[] } | undefined

export function loadJointReadScopeFile(hash: string): string[] {
  if (!/^[a-f0-9]{64}$/.test(hash) || hash.length !== 64) throw new Error("JOINT_INVALID_SCOPE_FILE_REFERENCE")
  if (cached?.hash === hash) return cached.ids
  const bytes = readFileSync(join(process.cwd(), "private", "joint-reader-scope", hash + ".ids"))
  if (bytes.length > jointReadIdLimit * 13 || createHash("sha256").update(bytes).digest("hex") !== hash ||
    bytes.some(byte => byte > 127)) throw new Error("JOINT_SCOPE_FILE_CHANGED")
  const ids = decodeJointReadIds(bytes.toString("ascii"))
  if (!ids) throw new Error("JOINT_SCOPE_FILE_INVALID_IDS")
  Object.freeze(ids)
  cached = { hash, ids }
  return ids
}
