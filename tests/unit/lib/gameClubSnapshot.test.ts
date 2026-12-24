import test from "node:test"
import assert from "node:assert/strict"
import { jointFixture, city, benfica } from "../../fixtures/jointTransfer"
import { jointTransferViews, validateJointTransferPayload } from "../../../lib/jointTransferContexts"
import { selectedGameMembership } from "../../../lib/realGameProjection"
import { zeroGameFreeAgentEconomics } from "../../../lib/publicEconomicOverlay"
import { gameClubSnapshotDecision, transferDecisionReadScope } from "../../../lib/transferReadScope"
import { projectionFixture } from "../../fixtures/realGameProjection"
import { assessReviewedRealGameProjection, reviewedRealGamePolicyHash } from "../../../lib/realGameProjection"

function fixture() {
  const p = jointFixture()
  p.gameClubSnapshot = { version: 1, snapshot: { ...p.game.snapshot, id: "synthetic-new-squad", origin: "GAME_SQUAD_FILE", contentHash: "e".repeat(64), rosterVersion: "synthetic-new-version" },
    evidenceHash: "f".repeat(64), nativeTeamIds: ["234"], nativeClubTeamIds: ["234"], economicsZeroBefore: false,
    membership: { ...structuredClone(p.jointTransfer.game), club: benfica } }
  return p
}
test("selected squad changes only GAME and retains original snapshot, REAL loan and national team", () => {
  const p = fixture(), original = jointFixture()
  validateJointTransferPayload(p)
  const view = jointTransferViews(p, "2026-11-27")
  assert.equal(view.game?.playingClub?.id, benfica.id)
  assert.equal(view.snapshotGame?.playingClub?.id, city.id)
  assert.deepEqual(p.game, original.game)
  assert.deepEqual(p.jointTransfer, original.jointTransfer)
  assert.deepEqual(view.real, jointTransferViews(original, "2026-11-27").real)
  assert.deepEqual(view.game?.nationalTeams, original.jointTransfer.game.nationalTeams)
  assert.equal(view.game?.evidence?.snapshot?.contentHash, "e".repeat(64))
  assert.equal(selectedGameMembership(p, false).club?.id, benfica.id)
})
test("explicit Game free agency has zero economics independently of the previous snapshot and Real", () => {
  const p = fixture(), s = p.gameClubSnapshot!
  s.membership.state = "FREE_AGENT"; s.membership.club = null
  s.nativeTeamIds = ["111592"]; s.nativeClubTeamIds = []
  for (const before of [false, true]) {
    s.economicsZeroBefore = before
    const transferContexts = jointTransferViews(p, "2026-11-27")
    assert.equal(zeroGameFreeAgentEconomics({ transferContexts }), true)
    assert.equal(zeroGameFreeAgentEconomics({ transferContexts }, "REAL"), false)
  }
})
test("new club without a native squad link is rejected", () => {
  const p = fixture(); p.gameClubSnapshot!.nativeTeamIds = ["10"]
  assert.throws(() => validateJointTransferPayload(p), /GAME_CLUB_NOT_IN_NATIVE_LINKS/)
})
test("a club update cannot silently replace national-team evidence", () => {
  const p = fixture(); p.gameClubSnapshot!.membership.nationalTeams = []
  assert.throws(() => validateJointTransferPayload(p), /GAME_CLUB_SNAPSHOT_INVALID/)
})
test("squad loan has separate GAME provenance and does not replace the REAL loan", () => {
  const p = fixture(), s = p.gameClubSnapshot!, real = structuredClone(p.jointTransfer.real)
  s.membership.parentClub = city
  s.membership.loan = { ...structuredClone(real!.loan!), context: "GAME", state: "ACTIVE_IN_SNAPSHOT", loanKey: "synthetic-new-game-loan",
    parentClub: { id: city.eaId!, name: city.name }, playingClub: { id: benfica.eaId!, name: benfica.name },
    purchase: { kind: "UNKNOWN", condition: null, evidenceUrl: null },
    evidence: { url: s.snapshot.sourceUrl, contentHash: s.evidenceHash, consultedAt: s.snapshot.observedAt, evidenceDate: null,
      snapshot: { version: s.snapshot.rosterVersion!, contentHash: s.snapshot.contentHash, effectiveAt: null } } }
  validateJointTransferPayload(p)
  assert.equal(jointTransferViews(p, "2026-11-27").game?.parentClub?.id, city.id)
  assert.deepEqual(p.jointTransfer.real, real)
  s.membership.loan = { ...s.membership.loan, evidence: { ...s.membership.loan.evidence,
    snapshot: { ...s.membership.loan.evidence.snapshot!, contentHash: "0".repeat(64) } } }
  assert.throws(() => validateJointTransferPayload(p), /GAME_CLUB_SNAPSHOT_LOAN_INVALID/)
})
test("read scope explicitly separates GAME-only from preserved paired readers", () => {
  const h = "a".repeat(64)
  assert.deepEqual(transferDecisionReadScope(gameClubSnapshotDecision(h, "GAME")), { contexts: ["GAME"], gameView: "EA_SNAPSHOT" })
  assert.deepEqual(transferDecisionReadScope(gameClubSnapshotDecision(h, "PAIRED_NATIVE")), { contexts: ["REAL", "GAME"], gameView: "EA_SNAPSHOT" })
  assert.deepEqual(transferDecisionReadScope(gameClubSnapshotDecision(h, "PAIRED_PROJECTED")), { contexts: ["REAL", "GAME"], gameView: "FUTSCOUT_PROJECTED" })
  assert.throws(() => transferDecisionReadScope("game-club-snapshot:v1:invalid:GAME"), /DECISION_INVALID/)
})

function selectedProjection() {
  const f = projectionFixture()
  f.eligibility.policyHash = reviewedRealGamePolicyHash
  const p = f.candidate
  p.jointTransfer.futscoutProjection = assessReviewedRealGameProjection(p, f.eligibility, f.movement, "2026-11-27")
  p.gameClubSnapshot = { ...fixture().gameClubSnapshot!, membership: structuredClone(p.jointTransfer.game),
    nativeTeamIds: ["10", "1370"], nativeClubTeamIds: ["10"], projectionSelected: true }
  return p
}
test("an explicitly selected reviewed projection supersedes the native view without replacing its evidence", () => {
  const p = selectedProjection(), native = structuredClone(p.gameClubSnapshot), source = structuredClone(p.game)
  validateJointTransferPayload(p)
  const views = jointTransferViews(p, "2026-11-27", "FUTSCOUT_PROJECTED")
  assert.equal(views.game?.playingClub?.id, benfica.id)
  assert.equal(views.game?.parentClub?.id, city.id)
  assert.equal(views.game?.displayContext, "FUTSCOUT_PROJECTED")
  assert.equal(views.snapshotGame?.playingClub?.id, city.id)
  assert.equal(selectedGameMembership(p, true).club?.id, benfica.id)
  assert.deepEqual(p.gameClubSnapshot, native); assert.deepEqual(p.game, source)
  assert.deepEqual(views.game?.nationalTeams, p.jointTransfer.game.nationalTeams)
  delete p.gameClubSnapshot!.projectionSelected
  assert.equal(jointTransferViews(p, "2026-11-27", "FUTSCOUT_PROJECTED").game?.playingClub?.id, city.id)
  assert.equal(selectedGameMembership(p, true).club?.id, city.id)
})
test("projection selection requires its reviewed payload and matching read scope", () => {
  const p = selectedProjection()
  assert.throws(() => jointTransferViews(p, "2026-11-27"), /PROJECTION_SCOPE_REQUIRED/)
  assert.throws(() => selectedGameMembership(p, false), /PROJECTION_SCOPE_REQUIRED/)
  delete p.jointTransfer.futscoutProjection
  assert.throws(() => validateJointTransferPayload(p), /PROJECTION_SELECTION_INVALID/)
})
test("projection selection retains an existing GAME economic zero and never zeros REAL", () => {
  const p = selectedProjection()
  p.gameClubSnapshot!.economicsZeroBefore = true
  const transferContexts = jointTransferViews(p, "2026-11-27", "FUTSCOUT_PROJECTED")
  assert.equal(zeroGameFreeAgentEconomics({ transferContexts }), true)
  assert.equal(zeroGameFreeAgentEconomics({ transferContexts }, "REAL"), false)
  p.gameClubSnapshot!.economicsZeroBefore = false
  assert.equal(jointTransferViews(p, "2026-11-27", "FUTSCOUT_PROJECTED").gameEconomicsZero, undefined)
})

function absentFromSelectedFile() {
  const p = fixture(), selected = p.gameClubSnapshot!
  selected.snapshot = { ...selected.snapshot, origin: "GAME_SQUAD_FILE", platform: "PC64", gameBuild: "1199",
    rosterVersion: "synthetic-1199; file date 2026-11-23", effectiveAt: null,
    effectiveDateEvidence: null, approvedForCareer: false }
  selected.membership = { ...selected.membership, state: "NOT_IN_SQUAD", club: null, parentClub: null, loan: null }
  selected.nativeTeamIds = []; selected.nativeClubTeamIds = []
  selected.absence = { eaPlayerId: p.eaPlayerId, snapshotHash: selected.snapshot.contentHash, matchedBy: "EA_ID", playerFound: false }
  return p
}
test("exact-ID absence is bound to the selected file while original GAME, REAL, nationals and economics survive", () => {
  const p = absentFromSelectedFile(), original = jointFixture()
  validateJointTransferPayload(p)
  const views = jointTransferViews(p, "2026-12-01")
  assert.equal(views.game?.clubLabel, "Não encontrado neste squad")
  assert.equal(views.game?.playingClub, null)
  assert.equal(views.game?.evidence?.snapshot?.contentHash, p.gameClubSnapshot!.snapshot.contentHash)
  assert.deepEqual(views.game?.nationalTeams, original.jointTransfer.game.nationalTeams)
  assert.deepEqual(p.game, original.game); assert.deepEqual(p.jointTransfer, original.jointTransfer)
  assert.deepEqual(views.real, jointTransferViews(original, "2026-12-01").real)
  assert.equal(views.snapshotGame?.playingClub?.id, city.id)
  assert.equal(selectedGameMembership(p, false).state, "NOT_IN_SQUAD")
  assert.equal(zeroGameFreeAgentEconomics({ transferContexts: views }), false)
  p.gameClubSnapshot!.economicsZeroBefore = true
  assert.equal(zeroGameFreeAgentEconomics({ transferContexts: jointTransferViews(p, "2026-12-01") }), true)
})
test("absence cannot be inferred from a template, another EA ID, a different hash or an unspecified file version", () => {
  const mutations: ((p: ReturnType<typeof absentFromSelectedFile>) => void)[] = [
    p => { delete p.gameClubSnapshot!.absence },
    p => { p.gameClubSnapshot!.absence!.eaPlayerId = "999999" },
    p => { p.gameClubSnapshot!.absence!.snapshotHash = "0".repeat(64) },
    p => { p.gameClubSnapshot!.snapshot.origin = "THIRD_PARTY_TEMPLATE" },
    p => { p.gameClubSnapshot!.snapshot.gameBuild = null },
    p => { p.gameClubSnapshot!.snapshot.rosterVersion = null },
    p => { p.gameClubSnapshot!.snapshot.platform = null },
    p => { p.gameClubSnapshot!.membership.club = benfica },
    p => { p.gameClubSnapshot!.membership.parentClub = city },
    p => { p.gameClubSnapshot!.membership.loan = structuredClone(p.jointTransfer.real!.loan) },
    p => { p.gameClubSnapshot!.nativeTeamIds = ["111592"] },
  ]
  for (const mutate of mutations) { const p = absentFromSelectedFile(); mutate(p)
    assert.throws(() => validateJointTransferPayload(p), /GAME_CLUB_SNAPSHOT_ABSENCE_EVIDENCE_REQUIRED/) }
  const changedNationals = absentFromSelectedFile(); changedNationals.gameClubSnapshot!.membership.nationalTeams = []
  assert.throws(() => validateJointTransferPayload(changedNationals), /GAME_CLUB_SNAPSHOT_INVALID/)
  const freeAgent = fixture(); freeAgent.gameClubSnapshot!.absence = absentFromSelectedFile().gameClubSnapshot!.absence
  assert.throws(() => validateJointTransferPayload(freeAgent), /GAME_CLUB_SNAPSHOT_ABSENCE_STATE_REQUIRED/)
})
