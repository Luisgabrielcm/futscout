import { createHash } from "node:crypto"
import { realGamePolicyHash } from "./realGameProjection"
export type JointTransitionRoots = { version: 1; policyHash: string; scopeHash: string; snapshotHash: string; baselineRoot: string; roots: string[] }
export function validateJointTransitionRoots(value: JointTransitionRoots, expectedScopeHash: string, baselineRoot: string) {
  const sha = /^[a-f0-9]{64}$/
  if (value.version !== 1 || value.policyHash !== realGamePolicyHash || value.scopeHash !== expectedScopeHash ||
    value.baselineRoot !== baselineRoot || value.snapshotHash !== "1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864" ||
    !Array.isArray(value.roots) || value.roots.length < 2 || value.roots.length > 512 ||
    value.roots.some(root => !sha.test(root)) || new Set(value.roots).size !== value.roots.length ||
    !value.roots.includes(baselineRoot)) throw Error("JOINT_TRANSITION_ROOTS_INVALID")
  return [...value.roots]
}
export const jointScopeHash = (ids: readonly string[]) => createHash("sha256").update(ids.join(","), "ascii").digest("hex")
