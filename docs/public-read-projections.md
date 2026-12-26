# Versioned public projections

Implementation branch: `codex/versioned-public-projections`. Runtime activation
is disabled by default. This document is not a Production acceptance receipt.

## Shared contract

Public readers in profiles, statistics, directories, rankings, comparisons,
favorites and squad planning use `projectPublicRead`. Administrative reads and
caller-owned database snapshots bypass this cache. Scout IA must reuse the same
read services; it must not create another public catalogue or provider pipeline.

The key contains the deployment/code identity, database namespace, source/schema
fingerprint, UTC date, context, locale and canonical reader arguments. Values
preserve dates, Maps, missing fields, zero and provenance. Errors, degraded
optional-source reads and oversized/unsupported results are not cached as
successful projections. The original reader remains the fallback.

`source_event` is append-only and records committed changes transactionally.
Count plus maximum sequence handles transactions committing out of order.
Rollback creates another source generation. Unregistered source tables disable
reuse until registration; unknown tables are global dependencies. Only reviewed
Player/statistic changes are scoped. Signed membership roots are global even
when their tables contain player IDs. Identity/visibility changes are global.

Concurrent version checks share only a query that has not been dispatched yet.
A caller arriving after dispatch must wait for a new query. Completed results
are never reused as a TTL cache, and transaction-owned checks bypass the queue.
This reduces connection pressure without extending source staleness or enlarging
the database pool.

Authenticated membership roots are verified in full once per committed public
generation. Only the verified root hash is cached as a certificate, never the
provider payload or private evidence. Within a source-bookended public reader,
later requests still check the requested selection, payload, snapshot and live
club identity. A change to any signed member invalidates the certificate, even
if that player was not requested. Standalone, custom-environment and
transaction-owned verification retains the original complete-root checks.

Public directory filtering uses fixed blocks of 200 authenticated memberships.
These blocks contain only the scalar club, league, loan and national-team fields
used by the existing filter builder; they never contain provider payloads or
private evidence. Rich membership data is loaded only for players on the current
page. A bounded, immutable process cache reuses two complete source generations;
compilation still visits every block to capture its manifest. Incomplete blocks,
identity mismatches and source changes fail closed. Public rich-body reuse is
bounded to 1,024 entries rather than retaining the entire catalogue in memory.
Remote preparation first visits fixed chunks of up to 2,000 approved memberships,
one chunk per authenticated operation, before preparing directories. Callers
cannot supply player IDs or custom ranges. This bounds the cold preparation work
instead of increasing the existing request timeout.

## Preparation and delivery

`publicReadPlan` paginates public identities, including historical players.
`publicReadCompile` accepts at most four fixed reader tasks; callers cannot
submit SQL, modules, payload values or private evidence. Both require the existing
admission signature, nonce, exact deployment and source revision. They are not
enabled in the existing Preview trust scope. Compilation has a separate lock
and must not hold promotion ownership. Results are stored immutably and checked
against their payload digest. A source race or incomplete/degraded compilation
does not authorize promotion.

The private worker preparation job is separately gated and runs against the
published, pinned selection after candidate handoff, including no-change EA
runs. It does not make staged players public. Until preparation finishes, the
same authoritative readers fill cache misses. Durable task markers permit a
bounded subsequent run to resume without recomputing completed identities;
the root manifest is stable regardless of optional nested cache hits. Source
changes invalidate markers. Preparation is not a substitute for release gates.

When a Production candidate's existing runtime attestation reports public
projections enabled, the promotor prepares the fixed membership chunks and four
context/locale directories before promotion admission. It reuses the existing
candidate admission signer and target checks, has a bounded deadline, and never
extends Preview trust. Failure blocks admission. The separately gated background
job subsequently prepares all public player/club/league tasks and resumes markers.

The Vercel Data Cache reuses versioned results between requests/instances. Filter
option GETs expose at most 40 choices per page and use CDN caching only with an
exact revision URL. No filter coverage is removed. Browser navigation/focus and
a bounded visible-page poll refresh changed revisions without resetting private
workspace state. Personalized responses and administrative routes are not CDN
cached. Full-page ISR is deliberately not asserted by this implementation.
The revision observer has no server-side database dependency in the root layout.
Its first client probe establishes the revision without an unnecessary refresh;
later changes and rollbacks refresh the current route. Existing static pages
remain eligible for static delivery, and a disabled API stops background probes.

Prepared records use bounded lossless gzip only when it reduces storage by at
least 15%; small entries remain uncompressed. Decoding has a strict output limit.
After verifying the exact payload/expiry digest and live expiry on every access,
the server may reuse a private decoded template. The LRU retains at most 128
templates and 8 MiB of uncompressed transport. Native structured copies detach
each consumer, including Dates, Maps, Sets and missing values; callers never
receive the private template. This avoids repeatedly inflating and walking the
same tagged transport without caching source revisions or extending validity.
The integrity digest includes the exact UTC validity boundary as well as the
payload. Storage reads normalize expiry explicitly in SQL, avoiding adapter
timezone conversion changing an immutable manifest on resume.

The hosted candidate bounds each function's pooled frontend connections to two
instead of ten. Acquisition remains bounded by the same eight-second budget,
and business statements are not replayed. This addresses aggregate connection
pressure across separate function instances; it must pass hosted progressive
loads before release and must not be described as a capacity improvement before
measurement.

## Activation gates

1. Reconfirm the active commit/selection, concurrent work and restricted identities.
2. Prove a current restorable backup, compatibility and additive migration rollback.
3. Apply `20261225090000_public_read_projections` transactionally. Its lock timeout
   aborts instead of waiting indefinitely on live writes. No player data is changed.
4. Validate preparation through the controlled cloud pipeline; bind coverage
   and resumable checkpoints to the immutable source and deployment manifest.
   Measure first-visit misses separately from post-preparation reads.
5. Verify field parity, source rights/expiry, independent enrichment, snapshots,
   replay, concurrency and rollback. Verify shared-cache hits on hosted instances.
6. Measure cold/warm browser readiness and mixed-route capacity against the actual
   Production baseline, within existing resource allowances.
7. Only then activate `FUTSCOUT_PUBLIC_PROJECTION_READS=1` and promote through the
   exclusive promoter. A failure preserves the previous public deployment.

Disable the feature to restore original dynamic readers. Preserve the source
journal and prepared rows during rollback; no destructive down migration is
required. Do not claim a hosted capacity level based on a mocked cache or on a
saturated developer machine.

Each compilation prunes at most 200 derived cache entries expired for more than
two days, using the expiry index and `SKIP LOCKED`. Source events, the recovery
journal and business records are never pruned by this operation. Rollbacks do
not require expired cache data: the authoritative readers rebuild it. Preparation
must still fit the existing provider allowance before its job is enabled.

## Configuration verification

Vercel sensitive variables are write-only. Empty values from environment-list
responses must never be used to claim runtime parity. Isolated tests use the
protected approved runtime copy, substitute only a loopback disposable database,
and keep all credentials out of artifacts. The admission-only configuration
proof compares hashes of an explicit allowlist of public-reader policies and
returns booleans only. It accepts neither arbitrary environment names nor SQL.

## Local verification

- `tests/unit/lib/publicReadProjection.test.ts`: transport, corruption, versioning,
  expiry, mutation isolation, source races and non-cacheable fallbacks.
- `tests/unit/services/playerSearchOptions.test.ts`: every option across pages,
  accent search, context and league membership, without external calls.
- `tests/unit/services/publicProjectionGateway.test.ts`: roles, strict operation
  schema and deployment/version pins.
- `tests/integration/publicReadPostgres.mts`: disposable loopback-only PostgreSQL,
  real migration/queries, out-of-order commits, rollback, schema changes and
  global authenticated-root invalidation. Never point it at Production.
