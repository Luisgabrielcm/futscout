import test from "node:test"
import assert from "node:assert/strict"
import { validateJointTransitionRoots, jointScopeHash, type JointTransitionRoots } from "../../../lib/jointTransitionRoots"
import { realGamePolicyHash } from "../../../lib/realGameProjection"
import { jointReadConfiguration } from "../../../lib/jointTransferContexts"
const scope=jointScopeHash(["1","2"]), baseline="a".repeat(64)
const manifest:JointTransitionRoots={version:1,policyHash:realGamePolicyHash,scopeHash:scope,snapshotHash:"1f9c086ea97c48273e78e330ff80eb0cb938cefc6edc94d2baed43f206788864",baselineRoot:baseline,roots:[baseline,"b".repeat(64)]}
test("only the exact approved roots belong to the transition; wildcard, duplicates and scope changes reject",()=>{
 assert.deepEqual(validateJointTransitionRoots(manifest,scope,baseline),manifest.roots)
 assert(!validateJointTransitionRoots(manifest,scope,baseline).includes("c".repeat(64)))
 for(const altered of [{...manifest,roots:[baseline,"*"]},{...manifest,roots:[baseline,baseline]},{...manifest,snapshotHash:"0".repeat(64)},{...manifest,policyHash:"0".repeat(64)}])assert.throws(()=>validateJointTransitionRoots(altered,scope,baseline))
 assert.throws(()=>validateJointTransitionRoots(manifest,"0".repeat(64),baseline))
 assert.throws(()=>validateJointTransitionRoots(manifest,scope,"d".repeat(64)))
})
test("file-backed transitions require explicit enablement and cannot mix with arbitrary CSV roots",()=>{
 const env={VERCEL_ENV:"preview",CLUB_CONTEXTS_PREVIEW_READ_ONLY:"1",JOINT_TRANSFER_READ_ENABLED:"1",JOINT_REAL_GAME_PROJECTION_READ_ENABLED:"1",JOINT_REAL_GAME_POLICY_SHA256:realGamePolicyHash,JOINT_TRANSFER_READ_MANIFEST_SOURCE:"DATABASE_INDEX",JOINT_TRANSFER_READ_MANIFEST_SHA256:baseline,JOINT_TRANSFER_READ_EA_IDS:"1,2",JOINT_TRANSFER_READ_TRANSITION_ENABLED:"1",JOINT_TRANSFER_READ_TRANSITION_FILE_SHA256:"e".repeat(64)}
 assert(jointReadConfiguration(env))
 assert.equal(jointReadConfiguration({...env,JOINT_TRANSFER_READ_TRANSITION_ENABLED:"0"}),null)
 assert.equal(jointReadConfiguration({...env,JOINT_TRANSFER_READ_TRANSITION_SHA256S:"c".repeat(64)+","+"d".repeat(64)}),null)
 assert.equal(jointReadConfiguration({...env,JOINT_TRANSFER_READ_TRANSITION_FILE_SHA256:"*"}),null)
})
