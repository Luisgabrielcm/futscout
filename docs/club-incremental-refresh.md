# Incremental competition refresh — staged, automatic synchronization OFF

The pending-club diagnosis does not authorize a name-based identity match. A selected
pointer is counted only after the authenticated reader succeeds. Timeouts and SQL
errors stop a batch; they are never classified as missing data.

## Independent primary leagues

Use the existing `publishClubCompetition` and `revertClubCompetition` with the
explicit final option `{ incremental: true }`. The guard runs after the primary
head has been locked and its expected publication/revision checked. It locks and
rejects active `ClubRealSeasonCurrent` dependents referencing that publication.
The default option preserves existing publication callers; it does not make them
an incremental executor. No scheduler or public rendering path invokes this job.

A league with dependent cup/European publications must remain held until an atomic
multi-head rebase and its reverse operation have been implemented and rehearsed.
Do not update the primary first and repair the dependent heads afterward.

## Operational gates

1. Reconfirm current public SHA/deployment, recoverable backup, database identity,
   exact heads/revisions and the full authenticated Game pointer baseline.
2. Journal a bounded source budget before requests; stop on 429/errors/incomplete
   pagination. Preserve each original envelope, capture time and hash. Never renew
   freshness without collecting a real observation. Reject unintended fixture ID
   removals; update scores/status only from the same fixture/team/edition identity.
3. Validate the signed competition identity and exact participants; prepare the
   new immutable bundle and record its hash plus expected previous head/revision.
4. Rehearse with the full schema and real writer; verify partial rollback,
   idempotence, lost-response reconciliation, independent reader and CAS reversal.
5. Validate protected Preview against the existing isolated database and inspect
   PT/EN, mobile/desktop before any Production write. Reconfirm the public baseline.
6. Execute once. For an uncertain result, independently inspect the head and
   immutable publication before considering another operation. Never blindly retry.
7. Keep the immutable receipt and prior head. Validate public data and all
   unaffected dependent snapshots. Roll back only with exact publication/revision.

## Local rehearsal, 2026-12-16

A three-request capture for provider competition 80/season 2026 produced a complete
380-fixture calendar; none of the previous 380 fixture IDs was removed. The full
PostgreSQL 17.2 fixture used 64 tables, 51 triggers, 246 constraints and 206 indexes,
with all 22,808 frozen pointers authenticated. Sixteen real-writer projections,
idempotence, injected partial rollback, lost-COMMIT reconciliation without resend,
wrong-revision rejection and CAS rollback passed. Original 20 LaLiga dependent heads
were first restored to the local fixture using the frozen plans, after checking
all publication IDs against a current Production read. No Production write occurred.

This proves only the independent-league path. It does not certify an atomic rebase
of leagues with dependents or an automatic executor. Automatic synchronization and
Trophies remain disabled/paused. Private source envelopes, journal, individual
club decisions and timings are outside Git under the local pending diagnostic run.

## New Real competition identities

Nine source-ID competition bindings cover 56 individually verified teams. The
optional `registerNewRealIdentity` writer mode requires a live full-root guard
before its first SELECT and inserts the new Real-only League/Registry identity
inside the same serializable transaction as the snapshots. It never updates an
existing Club or existing League identity. A provider-ID collision, changed club
binding or unexpected local identity aborts the entire transaction. Rollback
retains verified identity/history but deselects the new snapshot head via CAS.
