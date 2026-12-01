import test from "node:test"
import assert from "node:assert/strict"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { jointFixture, benfica } from "../../fixtures/jointTransfer"
import { jointHash, jointTransferViews, validateJointTransferPayload, type JointTransferPayload } from "../../../lib/jointTransferContexts"
import { preservedGameHash, validateRealOnlyMovement } from "../../../lib/realOnlyTransfers"
import { classifyMovement } from "../../../lib/jointTransferLoanSync"
import { loadCatalogModule } from "../../helpers/loadCatalogModule"
import { parsePlayerCatalogParams } from "../../../lib/playerCatalogParams"
import { prepareRealOnlyTransferBatch, type RealOnlyTransferCandidate } from "../../../services/realOnlyTransferPreparation"

const day = "2026-12-01"
function membership(): JointTransferPayload {
  const p = jointFixture()
  p.jointTransfer.real!.loan = null; p.jointTransfer.real!.parentClub = null
  p.jointTransfer.movements = [{ eaId: p.eaPlayerId, context: "REAL", kind: "CURRENT_CLUB_CONFIRMED", evidenceConfirmed: true,
    sourceUrl: p.real!.sourceUrl, evidenceHash: p.real!.evidenceHash, effectiveAt: null }]
  return p
}
function activity(state: "RETIRED" | "DECEASED" | "PROFESSIONAL_CAREER_INACTIVE") {
  const p = membership()
  p.real!.status = state; p.real!.club = null
  p.jointTransfer.real!.state = state; p.jointTransfer.real!.club = null
  p.jointTransfer.movements.at(-1)!.kind = state === "RETIRED" ? "RETIREMENT_CONFIRMED" : state === "DECEASED" ? "DEATH_CONFIRMED" : "PROFESSIONAL_EXIT_CONFIRMED"
  return p
}
function owner() {
  const p = membership(), contentHash = jointHash({ instruction: "synthetic owner club decision", eaId: p.eaPlayerId })
  const decision = { decisionId: "synthetic-owner-instruction", recordedAt: "2026-12-01T12:00:00.000Z", actor: "OWNER" as const, contentHash }
  p.real = { ...p.real!, evidenceKind: "OWNER_DECISION", sourceUrl: `urn:futscout:owner-decision:${contentHash}`,
    observedAt: decision.recordedAt, effectiveAt: null, evidenceHash: contentHash, ownerDecision: decision }
  p.jointTransfer.movements = [{ eaId: p.eaPlayerId, context: "REAL", kind: "OWNER_MEMBERSHIP_OVERRIDE", evidenceConfirmed: false,
    sourceUrl: p.real.sourceUrl, evidenceHash: contentHash, ownerDecisionHash: contentHash, ownerDecision: decision, effectiveAt: null }]
  return p
}
const { default: Profile } = loadCatalogModule<typeof import("../../../app/components/PlayerLoanContext")>("app/components/PlayerLoanContext.tsx", {})
const render = (p: JointTransferPayload, locale: "pt" | "en" = "pt") => renderToStaticMarkup(createElement(Profile, { value: jointTransferViews(p, day).real!, playerName: "Synthetic", locale }))

test("REAL activity statuses are distinct from free agency and leave the exact GAME snapshot unchanged", () => {
  for (const [state, label] of [["DECEASED", "Falecido"], ["PROFESSIONAL_CAREER_INACTIVE", "Fora do futebol profissional de associação"]] as const) {
    const p = activity(state), game = preservedGameHash(p)
    validateJointTransferPayload(p); assert.equal(validateRealOnlyMovement(p, day), "REAL_ONLY_ACTIVITY_STATUS")
    const view = jointTransferViews(p, day)
    assert.equal(view.real!.clubLabel, label); assert.equal(view.real!.realFreeAgent, false)
    assert.equal(view.real!.playingClub, null); assert.equal(preservedGameHash(p), game)
    assert.match(render(p), new RegExp(label)); assert.doesNotMatch(render(p), /Jogador sem clube|Agente livre/)
    p.jointTransfer.game.state = state
    assert.throws(() => validateJointTransferPayload(p), /MEMBERSHIP_INVALID/)
  }
})
test("professional retirement retains documented amateur activity without fabricating a club", () => {
  const p = activity("RETIRED")
  p.jointTransfer.real!.activity = { professional: "RETIRED", amateur: "DOCUMENTED", amateurClubUnknown: true }
  validateJointTransferPayload(p); assert.equal(validateRealOnlyMovement(p, day), "REAL_ONLY_RETIRED")
  assert.match(render(p), /atuação amadora documentada/); assert.match(render(p, "en"), /amateur participation documented/)
  assert.equal(jointTransferViews(p, day).real!.playingClub, null)
  p.jointTransfer.real!.state = "FREE_AGENT"; p.real!.status = "FREE_AGENT"
  assert.throws(() => validateJointTransferPayload(p), /ACTIVITY_QUALIFICATION_INVALID/)
})
test("club confirmation with unknown loan modality never claims no loan, a return or a permanent transfer", () => {
  const p = membership(); p.jointTransfer.real!.loanQualification = "UNKNOWN"
  validateJointTransferPayload(p); assert.equal(validateRealOnlyMovement(p, day), "REAL_ONLY_CLUB_CONFIRMATION")
  const view = jointTransferViews(p, day).real!
  assert.equal(view.playingClub!.id, benfica.id); assert.equal(view.loanStatus, "UNKNOWN")
  assert.equal(view.loanDates, null); assert.equal(view.parentClub, null)
  assert.match(render(p), /Modalidade do vínculo não confirmada/)
  assert.doesNotMatch(render(p), /Sem empréstimo documentado neste contexto/)
  p.jointTransfer.game.loanQualification = "UNKNOWN"
  assert.throws(() => validateJointTransferPayload(p), /UNKNOWN_LOAN_QUALIFICATION_INVALID/)
})
test("owner decision binds an immutable audit reference, stays unverified and is never linked as an external source", () => {
  const p = owner(), game = preservedGameHash(p)
  validateJointTransferPayload(p); assert.equal(validateRealOnlyMovement(p, day), "REAL_ONLY_OWNER_DECISION")
  assert.equal(p.jointTransfer.movements[0].evidenceConfirmed, false)
  assert.match(render(p), /Ajuste manual autorizado/); assert.doesNotMatch(render(p), /href="urn:/)
  assert.equal(preservedGameHash(p), game)
  const bad = structuredClone(p); bad.jointTransfer.movements[0].evidenceConfirmed = true
  assert.throws(() => validateJointTransferPayload(bad), /OWNER_OVERRIDE_BINDING_REQUIRED/)
  const badHash = structuredClone(p); badHash.real!.ownerDecision!.contentHash = "f".repeat(64)
  assert.throws(() => validateJointTransferPayload(badHash), /REAL_PROVENANCE_REQUIRED/)
  const badKind = structuredClone(p); badKind.jointTransfer.movements[0].kind = "CURRENT_CLUB_CONFIRMED"
  assert.throws(() => validateJointTransferPayload(badKind), /OWNER_OVERRIDE_BINDING_REQUIRED/)
  assert.throws(() => classifyMovement("OWNER_MEMBERSHIP_OVERRIDE", false), /MOVEMENT_EVIDENCE_REQUIRED/)
})
test("a later independently verified club may retain the historical owner instruction without falsifying its provenance", () => {
  const p = owner()
  p.real = { status: "CLUB", club: { name: benfica.name, eaId: benfica.eaId }, sourceUrl: "https://example.invalid/new-confirmation",
    observedAt: "2026-12-01T14:00:00.000Z", evidenceHash: "e".repeat(64), effectiveAt: null }
  p.jointTransfer.movements = [...p.jointTransfer.movements, { eaId: p.eaPlayerId, context: "REAL", kind: "CURRENT_CLUB_CONFIRMED", evidenceConfirmed: true,
    sourceUrl: p.real.sourceUrl, evidenceHash: p.real.evidenceHash, effectiveAt: null }]
  validateJointTransferPayload(p)
  assert.equal(p.jointTransfer.movements[0].evidenceConfirmed, false)
  assert.equal(validateRealOnlyMovement(p, day), "REAL_ONLY_CLUB_CONFIRMATION")
})
test("ordinary published payloads are not enriched, rehashed or mutated by the new optional representations", () => {
  const p = jointFixture(), frozen = JSON.stringify(p), before = jointHash(p)
  validateJointTransferPayload(p); jointTransferViews(p, day)
  assert.equal(JSON.stringify(p), frozen); assert.equal(jointHash(p), before)
  assert.equal(p.jointTransfer.real!.activity, undefined); assert.equal(p.jointTransfer.real!.loanQualification, undefined)
})
test("REAL activity filters never leak into the GAME query context", () => {
  for (const clubState of ["RETIRED", "DECEASED", "PROFESSIONAL_CAREER_INACTIVE"] as const) {
    assert.equal(parsePlayerCatalogParams({ membershipContext: "REAL", clubState }).clubState, clubState)
    assert.equal(parsePlayerCatalogParams({ membershipContext: "GAME", clubState }).clubState, undefined)
    assert.equal(parsePlayerCatalogParams({ clubState }).clubState, undefined)
  }
})
test("the batch planner requires separate owner authorization instead of pretending a manual decision is researched evidence", () => {
  const p = owner(), base = membership(); base.real = null; base.jointTransfer.real = null; base.jointTransfer.movements = []
  const candidate: RealOnlyTransferCandidate = { base, expectedBaseHash: jointHash(base), patch: {
    real: { membership: p.jointTransfer.real!, evidence: p.real! }, movement: p.jointTransfer.movements[0],
  }, proof: { identityConfirmed: true, movementTypeConfirmed: false, currentPlayingConfirmed: false, chronologyConfirmed: true,
    sourceFileVerified: true, sourceHash: p.real!.evidenceHash, currentSourceHash: p.real!.evidenceHash,
    currentObservedAt: p.real!.observedAt, authority: "OWNER_AUTHORIZED", ownerDecisionAuthorized: true, conflicts: [] }, gamePendingReasons: [] }
  const prepare = () => prepareRealOnlyTransferBatch({ candidates: [candidate], excludedEaIds: [], asOf: day })
  assert.equal(prepare().ownerDecisions, 1); assert.equal(prepare().transfers, 0); assert.equal(prepare().clubConfirmations, 0)
  candidate.proof.authority = "OFFICIAL"
  assert.equal(prepare().eligible, 0)
  candidate.proof.authority = "OWNER_AUTHORIZED"; candidate.proof.ownerDecisionAuthorized = false
  assert.equal(prepare().eligible, 0)
})
