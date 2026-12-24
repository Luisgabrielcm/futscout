# Public read architecture — audit decision

Status: assessment completed; no runtime or cache activation in this change.

The assessment uses the active Production successor of `95e2626`, `d113a26`.
Keep the experimental `9da58e5` lineage separate. Its pure statistics benchmark
does not establish a whole-page gain, a physical connection reduction or a
hosted capacity limit. Do not promote it as a structural solution.

## Decision

Move repeatable public work to the existing controlled publication boundary.
Extend the existing indexed/read projections and immutable candidate manifest;
do not build a second catalogue, writer, identity system or publication path.
Use the existing Vercel response/data caching capabilities only after their
versioning, invalidation, correctness and usage budget are homologated.

A SQL projection, React render memoization and in-flight deduplication are not
equivalent to a shared response cache. A completed public cache hit should not
reconstruct the full membership catalogue or re-read every provenance header.
Preserve provenance verification in the compiler/admission and bind its result
to the exact immutable public generation. Do not simply remove runtime checks.

## Required generation identity

An EA build alone is insufficient. Account for the application/projection
schema, selected Game digest, approved Real membership, economic references,
statistics and roster-cache observations, assets and rights, competition and
season publications, trophies, policies and temporal validity. Preserve locale,
context and canonical query distinctions. Only approved public fields belong in
the projection, never raw provider records, private evidence or credentials.

Audit every writer before enabling reuse. In particular, statistics can change
through both direct statistic writes and team-roster cache refreshes. The
existing catalogue/club snapshot/rollback hooks do not prove statistics cache
invalidation. Competition freshness and dated memberships can change without
an EA build or SQL update. Carry validity boundaries and do not serve an
expired projection through stale-while-revalidate.

Use the existing writer, journal and exclusive promoter to attest the complete
generation before admission. A partial compilation, missing dependency,
identity failure or unconfirmed invalidation preserves the previous public
generation. Rollback selects its matching generation and cache namespace.

## Rendering boundaries

- Credits and static interface shells can be pre-rendered by locale.
- Public profiles, club/league/country summaries, rankings and per-player
  statistics can reuse versioned public projections. Keep the user's return
  filters and selected context outside a globally shared personalized fragment.
- Search uses precomputed filter options and indexed public records. Do not
  hydrate the complete club-option universe on every query when an on-demand,
  bounded lookup can preserve the same available choices.
- Comparison composes the same per-player records. Do not pre-render the
  Cartesian product of player pairs or duplicate the statistics reader.
- Favorites, history and squad plans retain private client state and consume
  the same public records. Administrative/publication/recovery operations remain
  authenticated and uncached. Read-only POST endpoints are not automatically
  CDN-cacheable just because their result is public.

## Homologation requirements

1. Prove field parity and temporal/rights behavior against the current readers.
2. Verify every approved source writer, independent enrichment and rollback.
3. Demonstrate a response-cache hit without PostgreSQL work, across instances.
4. Measure cold fills separately from warm hits and simultaneous misses.
5. Test canonical parameters, locale/context separation, negative results and
   personalized state isolation; errors must not become successful cached data.
6. Measure actual content readiness, not merely the search form or first chunk.
7. Scope CPU counters to the browser document; they reset on full navigation.
8. Retain failures and distinguish laboratory limits from hosted saturation.
9. Check the existing plan's allowance before activating a cache workload or
   changing compute resources. No paid service or observability upgrade is
   authorized by this decision.

`concurrentCatalogueReads` bounds its deduplication map, not total concurrency:
when full it starts another read. Do not describe it as database backpressure.
Any future admission/backpressure limit needs its own measured workload budget;
increasing every instance's pool is not a substitute.

The operator's detailed evidence remains in the ignored audit directory. No
private telemetry or source datasets are added to the public source tree.
