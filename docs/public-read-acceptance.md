# Public read projection acceptance

This is an implementation and isolated-test record, not a Production acceptance.

- Last observed public deployment: `dpl_F4aHgCCmL6An9WfpRDS7ptaYT76u`, READY,
  commit `cc00ae8f7bf88a9b8e64288754722745755a8133`.
- Runtime candidate built locally: `951239e`; private worker candidate reconciled
  with remote main `c04fa5c`: `13e8aadc74b01a750f9e544d26f0c2fbe8639573`.
- No Production migration, feature activation, domain promotion or remote worker
  update was performed in this implementation session. PR #75 is unchanged.

## Implemented and checked

Versioned public reader projections, bounded lossless compression, immutable
manifests, source/schema invalidation, durable compilation markers, source race
checks, expiry propagation and cache-only retention are implemented. Shared
readers serve profiles, statistics, directories, economic data and squad data.
Filter choices load on demand without truncating the option catalogue.

Authenticated membership directories use compact blocks and bounded rich-body
reuse. Fixed chunks prepare the directory before promotion admission through the
existing restricted signer. Background preparation resumes all public entity
tasks after publication. Neither operation obtains database or promotion secrets
in Actions. Static layouts do not query the database to observe source revisions.

The last paired full suite ran 3,342 candidate tests: 3,329 passed, two failed,
11 skipped. The equivalent active baseline ran 3,322 tests: 3,309 passed, the same
two failed, 11 skipped. Failures are recorded in `jointTransferIntegration` and
`nativeGameAuthority`; assertions were not changed. Later affected tests cover
fresh-query coalescing, fixed preparation chunks, observer invalidation and
public/internal eligibility isolation. TypeScript, targeted lint and isolated
production builds passed. Real Prisma/PostgreSQL integration checks include
out-of-order commits, rollback, schema changes, caller-owned transactions,
expiry, source races and bounded retention with competing locks.

The explicit public/internal eligibility collision was reproduced and corrected;
this is separate from the pre-existing failures. A 48-card browser comparison
preserved order, totals, text, economics and canonical asset URLs. Image response
bodies were mocked for that data-parity check to avoid timing-dependent image
error fallbacks; it does not certify external image availability.

The final batched writer passes its unit tests, TypeScript, lint, Prisma schema
validation and an isolated production build. Real PostgreSQL tests verified
idempotent bulk insertion and rollback of fresh rows when another row's digest
conflicts. Payloads and every expected identity/digest are still verified.

The final local browser gate is **not accepted**: critical directory preparation
exceeded the unchanged 30-second request deadline after its membership chunks.
That failure is retained, not relabelled as a successful prepared visit. The
individual chunks took about 3–7 seconds under the later shared-host load.
Qualified hosted diagnosis must resolve this before promotion. A diagnostic
phase-logging patch is retained outside the release tree for that investigation.

## Measurements and limits

Paired isolated searches on the same restored data, before the last cache-scope
and static-shell fixes, reduced repeated Game search median from about 1,033 ms
to 56 ms and Real search median from about 3,367 ms to 70 ms. These are local
prepared-reader measurements, not Brazilian network or Production latency.

An earlier candidate completed two mixed HTTP rounds without errors through
250 concurrent clients. One round reached 500 clients without HTTP errors but
p95 was 16.1 seconds, so 1,000 was not run. After connection and static-shell
corrections, the two-instance laboratory fell below its free-memory guard before
load started. No final 100/250/500/1,000 hosted capacity claim is established.
All rejected and interrupted measurements remain in ignored audit artifacts.

Cold directory preparation previously exceeded a single operation's budget.
Fixed chunks subsequently measured about 0.6–2.8 seconds each; directory tasks
were below 13 seconds locally. A browser run without critical preparation timed
out on its first Real search and remains recorded. The intended release flow
must prove critical preparation before admission; a warm result cannot be
reported as an unprepared cold-miss result.

## Remaining release gates

1. Reconfirm concurrent backend/worker changes, runtime policy parity and backup.
2. Apply the additive migration safely and deploy the restricted worker/promotor
   changes without weakening their existing publication controls.
3. Prove protected hosted preparation, invalidation after catalogue and club/
   competition publication, rollback, browser journeys and shared-cache reuse.
4. Measure final progressive hosted capacity and enforce release thresholds.
5. Only after acceptance enable the feature and preparation gate and promote
   through the exclusive promotor. Preserve the current public deployment on any
   failure. Rollback disables the feature or restores the prior deployment;
   business data and the recovery journal are never deleted by cache retention.

Vercel billing reported zero remaining included credit, with build CPU and runtime
already metered. No additional charged hosted build/load was started. Additional
consumption requires the owner's financial authorization; no new service is
needed. The existing automatic catalogue and enrichment jobs remain untouched.
The financial decision is pending; no approval is inferred from elapsed time.

## Hosted addendum — 2026-12-26

This addendum supersedes the earlier hosted-status and financial statements;
the unsuccessful measurements above remain historical evidence. The owner
authorized up to USD 5 of additional Vercel usage and the catalogue restore
to temporary, isolated Prisma Postgres in us-east-1. No paid service or plan
upgrade was provisioned.

The restored catalogue contains 24,782 Player rows and 22,808 contextual
selection rows, including retained records. These are database counts, not an
assertion that every row is currently active in Game. The four shared honours
tables were also restored: 491 rows, with complete canonical row hashes equal
to the verified source. No Production business rows were written.

The hosted runtime tested is `41b1df3`; the release candidate was subsequently
reconciled with public `8338d8173be8c80a2315864be3f616b7a3311cd9` as `197399e`.
The private worker candidate `8af4037` preserves remote `b6aed64`.
Thirty-one tests directly affected by the latest concurrent club changes pass.
The last complete candidate suite ran 3,370 tests: 3,357 passed, two failed,
11 skipped. The same two failures were reproduced on the equivalent published
baseline; they were not hidden or weakened. Later transport tests, TypeScript,
targeted lint and protected hosted builds passed.

Cold critical preparation passed in 101.7 seconds under its unchanged
120-second aggregate deadline. After the honours restore changed the source
revision, preparation passed again in 101.0 seconds, with 53 authenticated
steps and a maximum step of 11.5 seconds. Fixed sections and deduplication
prepare 34 directory tasks representing the four context/locale views.
Completed membership proofs are reused only within the verified source
generation; payload/expiry digests and source bookends remain mandatory.

Mixed-route, short HTTP bursts in the private hosted laboratory measured:

| Simultaneous requests | HTTP errors | p95 |
| --- | --- | --- |
| 8 | 0 | 4.76 s |
| 25 | 0 | 4.15 s |
| 50 | 0 | 3.03 s |
| 100 | 0 | 2.99 s |
| 250, two rounds | 0 | 2.97–3.23 s |
| 500, two rounds | 0 | 6.17–6.18 s |
| 1,000 | 153 | 9.90 s |

Testing stopped on the 1,000-request errors. This tier is not homologated;
500 is a bound observed for these short bursts, not a promise of 500 complete
simultaneous browsing sessions or sustained Production capacity. The earlier
baseline had two HTTP 504 responses at 25 requests under the same laboratory
15-second page cap. Cold baseline and prepared-candidate measurements must not
be presented as equivalent cache conditions or as measured Production gains.
The pool remains at 10 connections with its existing 8-second acquisition
budget. The former independent 750-ms probe timer was replaced with one
remaining-budget deadline and late-connection cleanup, without replaying SQL.

Eight candidate browser journeys passed across PT/EN, Game/Real and desktop/
mobile. Direct, real-reader parity checked 96 complete rows against published
reader logic, including economics, ordering and totals. External asset requests
were blocked during browser isolation; this does not certify external image
availability and no source asset URL was substituted.

At 19:03 UTC, additional metered laboratory usage was USD 0.5272. The increment
across all Vercel projects was USD 0.9244, including concurrent work; it is not
an attribution of that entire amount to this task. Billing can lag. The load
controller has already used 3,999 of its 4,000-request cap; do not bypass that
cap or start another load wave without a justified budget review.

A fresh direct-connection backup was restored into a guarded local database.
Separating pre-data, data and indexes avoided the failed long single-transaction
laboratory restore. Complete business/journal restore passed in 64.6 seconds;
the honours backup has independent row-hash verification. Backup transport uses
Prisma's documented direct hostname with physical database/cluster verification;
the public runtime continues using only the pooled DATABASE_URL.

Production remains at `8338d81`. Automatic approval review explicitly rejected
application of `20261225090000_public_read_projections`: this is a different
Production migration from the one previously authorized. It has not run. Do
not bypass the rejection, indirectly execute it, enable the public feature or
promote the candidate until the owner specifically authorizes that migration
and the remaining real-runtime/promoter gates pass. It adds cache/source tables
and invalidation triggers, with transactional DDL, a 2-second lock timeout and
a 30-second statement timeout; it does not rewrite player records.

No remote worker update, public feature activation, Main domain promotion or
Production job change was performed. The protected Main candidates retain the
previous 94 runtime names plus their explicit candidate-only projection flag.
Reconfirm the active deployment, journal, backup, current source hashes and
concurrent changes after authorization; never assume the baseline stayed fixed.

The final protected Main build is `dpl_cx8yotUS5YHyEWuNKQKkxrtLpHCJ`, READY,
commit `197399e963e844df9f1632986e330ac452f4bebf`. All 3,183 source-file hashes
match the prepared input, all 94 prior runtime names remain present, and the
only additional name is the candidate-only projection flag. Archive-transport
builds were retained but rejected for promotion: Vercel exposed only their two
archive inputs, preventing the promoter's individual-file attestation. Use the
existing ordinary file upload for Main releases; never weaken source checks to
accept an archive-only tree. The public alias remains on `8338d81`.

At 19:12 UTC, the provider revised additional laboratory usage to USD 0.5088;
the aggregate increment across all monitored projects was USD 1.0288, including
concurrent work. These are provisional metered figures, not a settled invoice
or a precise allocation of every shared-project charge to this task. No further
load testing is running. The local verification PostgreSQL cluster was stopped
without deleting its backup or restored files. The authorized temporary cloud
database remains private and expires at its recorded provider deadline.

### Explicit authorization and transactional application — 26 December 2026

The owner subsequently authorized the exact migration
`20261225090000_public_read_projections`. The earlier approval rejection above
is historical and no longer an outstanding permission requirement. A fresh
four-schema backup was restored and verified before the migration committed at
19:50 UTC. The migration SHA-256 was
`f93426903bc5d3c0aae41b2e793e2eb17fdff868842d4d863107ecc31234d95b`.
Before/after counts were unchanged: 24,782 Player rows and 22,808 selection
rows. No business rows or public domain bindings were written. The durable
receipt is `production-schema-receipt.json` in the protected audit output.

The new decoded-template cache and bounded two-connection pool completed
isolated hosted bursts through 1,000 varied HTTP requests without HTTP errors.
At 500 requests the two p95 results were 6.04 and 7.33 seconds; at 1,000 the
p95 was 10.80 seconds and failed the existing 10-second gate. This is not a
claim of 1,000 complete browser sessions or approved Production capacity.
The failed latency result is retained. Publication remains gated.

Subsequent review corrected scoped invalidation when economics readers pass an
EA ID rather than an internal ID or slug. Identity-specific revision reads now
coalesce only callers waiting for a future SQL snapshot; completed results are
never reused. The actual PostgreSQL integration fixture covers EA-ID updates,
source bookends, rollback and out-of-order commits. No projection payload,
source-integrity, provenance or publication gate was weakened.

### Representative hosted qualification — Node.js 24

The existing isolated Vercel project defaulted to Node.js 26 while Main used
Node.js 24. This difference was discovered and corrected in the isolated project
only. Earlier results, including failed cold bursts, remain archived and must
not be presented as runtime-equivalent measurements.

The reconciled candidate `7bc8c3853ce3e175927787614c522cf441952590` was built in
Node.js 24, iad1, with the existing standard runtime resources and the restored
official catalogue. Its authenticated critical preparation passed in 102.19 s.
The actual Production baseline `4d1c84f107ba73081c466286636102eea6fa8f74`,
reproduced separately on the same isolated database/runtime, returned 53 errors
in a 100-request cold burst (p95 16.78 s). The prepared candidate progression:

| Concurrent HTTP requests | Errors | p95 |
| --- | --- | --- |
| 100 | 0 | 7.80 s |
| 250 | 0 | 3.53 s |
| 500 | 0 | 5.67 s |
| 1,000 | 0 | 7.07 s |

These are short mixed-route bursts, not a certification of 1,000 sustained
browser sessions. Cold baseline and prepared candidate are explicitly different
cache conditions, as expected from the preprocessing architecture; no paired
cold-to-cold speedup percentage is claimed. All levels passed the unchanged
10-second latency gate. The unsuccessful Node.js 26 retest remains recorded.

The complete unit suite passed: 3,390 passed, 11 skipped, zero failures,
using the original 1,536-MB heap and serial test-file execution. The worker's
reconciled authentication, preparation, rollback and concurrent club-admission
fixtures passed 31 tests. Earlier resource-limited failed test attempts remain
retained. No Production domain or project runtime flag was changed during these
qualifications; activation still requires exact Main source/runtime attestation,
the exclusive promoter, journal and public checks.
