# Performance: shared public reads

## Scope and invariants

Use the deployed catalogue/club versions and existing indexed projections. Game
and Real retain separate policies. No fields, evidence checks, source rights,
sorting, pagination, player population or UI sections are removed to improve a
timing. Never increase the connection pool to conceal excess work.

The current bottlenecks include a serial chain of selection/economic/roster
reads and transport of full team JSON to obtain observations for one or two
players. Real statistics must continue verifying complete persisted row digests,
provider identity and birth date; transfer aggregation remains unchanged.

## Changes

- Filter the existing team/season JSON cache by requested provider IDs inside
  PostgreSQL; return original entries and source timestamps without altering
  their digest or interpretation. The existing team/season index still bounds
  the candidate caches. No external provider request or new database index.
- Execute independent statistical, economic and selected-club reads in parallel
  for the expanded Real comparison. Preserve Game's prior acquisition order.
- Real profile alternatives request the shared reference projection without
  loading season statistics a second time. Only the statistical comparison opts
  into that relation; the profile retains its own complete statistical section.
- Card batches start their independent published Career economic read alongside
  assets and manual/research economics, avoiding an extra serial network phase
  while preserving source precedence and the bounded pool.
- Resolve published Game brand references before querying the mutable registry:
  those exact references already superseded registry results. Real still reads
  its own registry; unknown/blocked references retain the original policy.
- Coalesce pending identical selected-player, brand, club-directory, Real-profile
  and search-option reads, bounded per instance and separated by context/filter/
  locale. Release successes and failures immediately after completion. There is
  no TTL-result cache or cross-request reuse of a transaction's uncommitted view.
- Hosted logs identified `CONNECTION_CLOSED` retries. Reused public Prisma
  gateway sockets idle for at least one second are verified before caller SQL,
  using the existing bounded SELECT 1 probe and replacement policy. Fresh/active
  borrows add no probe. Pool size stays 10, acquisition stays 8 seconds, and no
  application statement or transaction is replayed by the connection wrapper.
- For ordinary native Game searches whose SQL predicate does not consume joint
  membership, page the existing indexed selection first, then authenticate and
  enrich the page identities. The shared reader still verifies the complete
  approved root. Real, loan/national/parent-club and economic-filter paths retain
  their complete membership reader; no predicate or displayed field is omitted.

This reduces duplicated work without requiring new cache services. Existing
immutable indexed generations continue handling publication and rollback. A
later request reads the current database; an in-flight read stays on its own
consistent view. Never cache a failed optional roster read as a permanent absence.

## Measurement contract

Reconcile the actual Production SHA and deployment first. Preserve raw failed
measurements. Compare identical routes and data against that immutable baseline,
alternating baseline/candidate order. Measure first observation separately from
warmed repetitions: a first request does not prove a cold Vercel instance or a
cold PostgreSQL buffer cache. Do not flush Production caches to manufacture one.

Report HTTP headers/first byte, final streamed response and browser readiness/
hydration/interaction separately. A fast streamed shell is not a fast completed
page. Source SQL execution and network acquisition are not browser render time.

Higher-load tests run only against isolated data and deployments. Advance from
8 to 25, 50, 100, 250, 500 and 1,000 only after the preceding stage is stable and
the existing laboratory has headroom. An aborted/saturated stage establishes a
limit, not a passing result. Do not extrapolate local capacity to Vercel capacity.

All release work retains the exclusive promoter, durable journal, rollback,
automatic builds, existing jobs, data and PR #75.
