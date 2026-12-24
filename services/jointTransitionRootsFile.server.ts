import "server-only"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { jointScopeHash, validateJointTransitionRoots, type JointTransitionRoots } from "../lib/jointTransitionRoots"
const cache = new Map<string, readonly string[]>()
export function loadJointTransitionRoots(hash: string, ids: readonly string[], baseline: string) {
  if (!/^[a-f0-9]{64}$/.test(hash)) throw Error("JOINT_TRANSITION_FILE_HASH_INVALID")
  const key = [hash, jointScopeHash(ids), baseline].join(":")
  const cached = cache.get(key)
  if (cached) return [...cached]
  const bytes = readFileSync(join(process.cwd(), "private", "joint-transition-roots", hash + ".json"))
  if (bytes.length > 100000 || createHash("sha256").update(bytes).digest("hex") !== hash) throw Error("JOINT_TRANSITION_FILE_CHANGED")
  const roots = validateJointTransitionRoots(JSON.parse(bytes.toString("utf8")) as JointTransitionRoots, jointScopeHash(ids), baseline)
  cache.set(key, Object.freeze(roots))
  return [...roots]
}
