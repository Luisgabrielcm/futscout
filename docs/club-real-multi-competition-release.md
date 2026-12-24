# Club Real multi-competition — 2026-12-15

Candidate extends the published LaLiga snapshots; no public request calls API-Football. Automatic synchronization remains OFF.

## Reviewed coverage

| API competition | Edition | Unique fixtures involving the covered clubs | Clubs | Reading |
|---|---|---:|---:|---|
| 140 LaLiga | 2026/27 | 380 | 20 | Published legacy table and fixtures preserved |
| 143 Copa del Rey | 2026/27 | 44 | 20 | Known knockout stage only |
| 2 Champions League | 2026/27 | 40 | 5 | 36-row league-phase table |
| 3 Europa League | 2026/27 | 16 | 2 | 36-row league-phase table |
| 848 Conference League | 2026/27 | 8 | 1 | Qualifiers plus league phase; 36-row table |
| 556 Supercopa | 2027 (provider season 2026) | 2 | 4 | Known semifinal only |

490 unique fixtures total: the original 380 plus 110 additional fixtures. These are scheduled and completed matches, not 490 games played. Friendlies 667 (115 fixtures) and Como Cup 1236 (3) are excluded pending identity/edition review. Per-club aggregate counts: Real Madrid 48; Barcelona 48; Atletico 48; Athletic 41; Betis 49; Villarreal 49; Real Sociedad 48; Celta 48; Osasuna 41; Valencia 41; Getafe 48; Rayo 40; Espanyol 39; Sevilla 41; Alaves 41; Elche 40; Deportivo 41; Racing 40; Levante 40; Malaga 41.

Fixture observations were frozen on 15 December around 11:01 America/Cuiaba; European tables at 11:26. Legacy LaLiga remains the observation of 14 December 21:09. Fixture and table timestamps are independent. Omitted fixtures retain their earlier payload and observation time; omission never proves elimination.

## Exact official-date decision

Only fixture 1598253: API competition 556, season 2026, home 548, away 541, raw date `2027-02-02T19:00:00+00:00`, raw timestamp `1801594800`. RFEF confirms 3 February 2027 at 20:00 Spain (`2027-02-03T20:00:00+01:00`). All identifiers and raw timestamp must agree before projection; divergence withholds that fixture for review. Stored provider date remains unchanged. The other semifinal is not modified.

Evidence: https://rfef.es/es/noticias/la-rfef-presenta-en-estambul-la-supercopa-de-espana-2027

## Persistence and recovery

Three additive tables hold immutable per-club competition snapshots, immutable publications and a revisioned current pointer. Existing LaLiga tables, global club identities and player profiles are unchanged. A club publication is atomic with serializable transaction, advisory lock and current-pointer CAS; no automatic retry. The legacy primary publication and all identity fields are checked. Unknown competitions cannot be imported.

The offline command requires explicit operation, expected pointer/revision, exact physical cluster/database identity, input plan and durable journal. An unresolved intent blocks a new publication. On uncertain response, reconcile the persisted manifest and current pointer before any further write. Rollback compares the current pointer/revision and restores its predecessor; immutable history remains. Stop if either precondition changed.

Isolated rehearsal: 20 publications, 32 snapshots; independent read for every club; same-plan idempotence; injected partial insert failure; lost-commit-response reconciliation; stale revision/identity rejection; incremental status/score revision and current-pointer reversal. Before/after player, club, league and legacy-current hashes match. Synthetic score revisions exist only in a separate scratch schema, never in the Preview dataset or Production.

## Release gates

1. Reconfirm current public deployment/SHA; merge parallel changes and rerun affected checks if it changed.
2. Freeze candidate SHA and migration LF checksum; create protected Preview using the already approved isolated database, read-only runtime, no API key, no persistent environment changes.
3. Validate all 20 calendars, competition selectors/tables/stages, exact Supercopa date, PT/EN, mobile/desktop, catalog/profile/admin.
4. Before Production writes: physical database identity, recoverable backup, legacy current and 20 exact club identities; check pending additive migration and frozen plan hashes. Stop on divergence.
5. Apply only the additive migration after authorization; publish each club with fresh CAS preflight and durable receipt, reconcile uncertainty. Read every result independently.
6. Create a Production candidate without domain promotion using Production configuration, validate all dependent reads, then consider promotion of that exact deployment. Preserve predecessor for code rollback and new publication receipts for data rollback.

No automatic synchronization activation is included. First validate an incremental frozen collection and its executor before scheduling. Existing freshness TTL remains in force; unavailable/stale data is not fabricated.

Private operational evidence is retained outside Git under `audit/output/club-multi-date-review/` in the earlier club worktree: `rehearsal.json`, `isolated-receipts.json`, `writer-final-guard.json`, `cli-check.json`, `final-plan-hashes.json` and Preview reports. No credentials are included in this document or tracked plans.

## Full Game pointer baseline — prepared, not released

The complete-schema PostgreSQL 17.2 rehearsal passed locally on 2026-12-15 with 22,804 authenticated pointers and four external selections. Real writer publication, exact equality, concurrent changes, injected failure, uncertain-commit reconciliation, idempotency and reversal were exercised. Independent reads confirmed 20 clubs, six competitions and 490 fixtures. This does not prove continuous remote connection stability and does not authorize bypassing the current Production preflight or Preview gates. No snapshot was written remotely.

A bounded Production measurement authenticated all 22,804 entries: server planning 68.806 ms, execution 216.959 ms, row round trip 2,532 ms for 9,819,773 protocol bytes, local object construction 47.773 ms and root calculation 408.511 ms. Server EXPLAIN and transfer are separate runs; the first-row/last-row interval overlaps server streaming and is not pure network time. Existing hash joins/whole-table scans are appropriate to that observed full-table workload. No permanent index migration was justified. The intermittent connection/reset cause remains unknown; an administrative attempt failed before SQL.

`prepareFrozenRootGuard` uses a dedicated direct session. It copies all selection metadata, including out-of-scope/hidden entries, into an immutable pg_temp relation under a consistent preparation snapshot. Only temporary state is written; it is discarded when the connection closes. The complete approved root and all-tuple seal are calculated from the previously frozen request outside the snapshot publication transaction. Temporary preparation must then match every persisted frozen tuple exactly. No timestamps are interpreted or rewritten.

Inside each snapshot transaction the writer takes SHARE locks on selection, revision, roster-reference and player tables, checks the physical session, source-relation identities and temporary-relation OID, then compares every tuple with FULL OUTER JOIN and bytewise text equality. Inserts, removals and changes outside the approved index also abort. Counts and hashes alone are not used as equality proof. The temporary relation rejects data modification. Switching pool backends or reconnecting invalidates the guard; it must never silently rebuild a baseline after divergence.

Publication and reversal cannot omit this guard, even in an isolated or previously unknown database. The offline CLI accepts `--root-baseline <approved-request.json>` in addition to its existing explicit database/plan/CAS/journal arguments. That file supplies the previously approved scope IDs, expected root, physical database identity and every frozen tuple, including out-of-index selections; the operator must obtain them from the validated runtime recipe and frozen release receipt, never calculate a new accepted root after a mismatch. A batch executor should prepare the guard once and reuse the same direct session across the 20 independent club transactions.

Keep statement/lock deadlines bounded (preparation 15s/3s, publication statement deadline 8s). On uncertain client read timeout close the session rather than queue another command on its unconfirmed protocol. Preserve the original error if rollback also fails. Commit uncertainty still requires independent receipt/current reconciliation before any further write. The additive migration is already applied and must not be repeated. Automatic synchronization remains OFF.

Capture that request once with captureFrozenRootBaseline (bounded keyset pages under one READ ONLY snapshot), authenticate after ROLLBACK, and save with exclusive file creation. Resume must reuse the original file, never recapture a newly accepted outside-index baseline. Preparation compares every temporary tuple exactly against the persisted tuple vector before producing a usable guard.

Acquire the source SHARE locks before any SELECT (including the advisory-lock SELECT) establishes the SERIALIZABLE snapshot; otherwise a snapshot older than lock acquisition could miss a now-committed change. See https://www.postgresql.org/docs/17/sql-lock.html. The real concurrency rehearsal confirmed this ordering: a commit before source-lock acquisition was observed and rejected; updates attempted while SHARE locks were held were blocked.

The full actual-pointer join is a MATERIALIZED CTE before the bytewise FULL OUTER comparison. The complete-schema PostgreSQL 17.2 rehearsal exposed a nested-loop plan approaching 51 million estimated cost when the explicit C-collation comparison was flattened through the source joins under LIMIT 1. Local ANALYZE did not fix it. The materialization boundary retains all tuples and equality checks while preventing that join collapse; transaction time limits remain unchanged. The full assertion then completed in 326 ms locally instead of hitting its 8-second statement deadline.
