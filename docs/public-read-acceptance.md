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
