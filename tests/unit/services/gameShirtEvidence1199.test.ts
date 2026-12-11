import test from "node:test"
import assert from "node:assert/strict"
import { projectionFixture } from "../../fixtures/realGameProjection"
import { assessRealGameProjection } from "../../../lib/realGameProjection"
import { jointTransferViews, validateJointTransferPayload, type JointTransferPayload } from "../../../lib/jointTransferContexts"
import { gameShirtFrameHash, shirtEvidenceHash, shirtSnapshot1199, isShirtOnlyAddition, validateGameShirtEvidence } from "../../../lib/gameShirtEvidence1199"
import { gameTeamAssignment } from "../../../lib/eaGameTeamAssignments"
function fixture() {
 const f=projectionFixture("800001"),p=f.candidate
 p.jointTransfer.futscoutProjection=assessRealGameProjection(p,f.eligibility,f.movement,"2026-11-17")
 const original=structuredClone(p),game=jointTransferViews(p,"2026-11-17","FUTSCOUT_PROJECTED").game!
 const raw={playerid:800001,teamid:Number((game.playingClub as unknown as {eaId:string}).eaId),jerseynumber:9,position:28}
 const body={version:1 as const,eaId:p.eaPlayerId,snapshotHash:shirtSnapshot1199,rosterVersion:"1199" as const,platform:"PC64 MAIN" as const,
  gameFrameHash:gameShirtFrameHash(p),observedAt:"2026-11-27T19:57:39.141Z",club:[raw],national:[]}
 p.gameShirtEvidence1199={...body,evidenceHash:shirtEvidenceHash(body)}
 return {p,original,team:String(raw.teamid)}
}
test("shirt is independent of loan and position; membership and REAL remain exact",()=>{
 const {p,original,team}=fixture();validateJointTransferPayload(p)
 const after=jointTransferViews(p,"2026-11-17","FUTSCOUT_PROJECTED"),before=jointTransferViews(original,"2026-11-17","FUTSCOUT_PROJECTED")
 assert.deepEqual(after.real,before.real);assert.deepEqual(p.jointTransfer,original.jointTransfer)
 assert.deepEqual(gameTeamAssignment(after.game,"club",team),{shirt:9,position:undefined})
 assert.equal(gameTeamAssignment(after.game,"national",team),undefined)
 assert.equal(isShirtOnlyAddition(original,p),true)
})
test("wrong EA identity, source hash and changed frame reject",()=>{
 for(const kind of["identity","hash","frame"]){const{p}=fixture();const e=p.gameShirtEvidence1199!;if(kind==="identity")e.eaId="999";if(kind==="hash")e.snapshotHash="0".repeat(64);if(kind==="frame")p.game.evidenceHash="1".repeat(64);const{evidenceHash:_,...body}=e;void _;e.evidenceHash=shirtEvidenceHash(body);assert.throws(()=>validateGameShirtEvidence(p),/GAME_SHIRT/) }
})
test("same name cannot authorize an unbound team, and missing evidence stays absent",()=>{
 const{p,original,team}=fixture();assert.equal(gameTeamAssignment(jointTransferViews(original,"2026-11-17","FUTSCOUT_PROJECTED").game,"club",team),undefined)
 p.gameShirtEvidence1199!.club[0].teamid=999;const{evidenceHash:_,...body}=p.gameShirtEvidence1199!;void _;p.gameShirtEvidence1199!.evidenceHash=shirtEvidenceHash(body)
 assert.throws(()=>jointTransferViews(p,"2026-11-17","FUTSCOUT_PROJECTED"),/ACTIVE_TEAM_CHANGED/)
})
test("a REAL or membership mutation cannot be treated as a shirt-only publication",()=>{
 const{p,original}=fixture();(p as JointTransferPayload).jointTransfer.real!.nationalCoverage="KNOWN"
 assert.equal(isShirtOnlyAddition(original,p),false)
})
