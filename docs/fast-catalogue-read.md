# Public read latency and derived statistics

Targets are initial content below 2 s, search/comparison near 1 s and recurring
SPA navigation below 500 ms. Report observed server response, completed streamed
content and browser readiness separately; do not label these goals as achieved
without hosted measurements. A new browser is not proof of a cold server/cache.

## Opt-in relation read model

Use the shared indexed selection first and fetch only eligible page identities.
An opt-in generated Prisma reader aggregates relations in PostgreSQL. It shares
the primary runtime's physical pg pool, size and acquisition limits. It never
creates another pool, receives other credentials or uses DIRECT_URL. Unknown
destinations retain the established reader. Preview keeps its read-only adapter.
Global ownership uses the pool object, preventing duplicate reader instances
when server chunks load the helper more than once.

The primary schema, client, writer and caller-owned transactions keep their
existing relation strategy. The build derives the extra client from that same
authoritative schema automatically, never a separately maintained model copy.
Generated code and temporary schemas are not committed or uploaded as inputs.

Rejected during the 7.9.1 rehearsal: placing both generators in schema.prisma.
Even with empty previewFeatures on the primary generator, its generated read
behavior changed. The separate temporary schema avoids that global change.
Hosted parity checks compare the deployed primary, regenerated primary and
opt-in reader, including physical SQL counts, zero/null, dates and decimals.

The standalone Career reader aggregates its player, state and completion-pin
inputs in one SELECT, inside the same verified RepeatableRead SET/SHOW/rollback
protocol. Projection and source/identity/rights validation run after connection
release. Caller-owned sorting/writer snapshots never switch clients or share
uncommitted views. No migration or economic value change is involved.

Prisma documents the opt-in strategy at
https://www.prisma.io/docs/orm/v7/reference/prisma-client-reference . Keep this
preview isolated until a later upgrade is separately validated.

## Automatically refreshed statistical projections

All public consumers retain the shared real-statistics reader. Current source
rows and filtered roster entries are read on every request. Only the pure view
is cached by identity, birth, full persisted rows and exact source digests and
collection dates. Reuse across tabs never relies on a TTL or updatedAt alone.
Edits, deletions, source changes and rollback immediately change the content key.
Actual source digests preserve original JSON serialization, not merely semantic
key order. Unrelated player/economic inputs do not invalidate this projection.

The per-instance LRU has 256 entries and at most 1 MiB of serialized views;
oversized results are not retained. Shared outputs are cloned/frozen, and no raw
provider cache is retained. This is bounded derived-state reuse, not a claim of
a new persistent distributed database materialization or remote cache service.

Preserve all failed measurements. Compare against the actual active commit;
stop capacity progression at errors, memory pressure or the latency boundary.
Publish only through the exclusive promoter with the journal and rollback.

Hosted/laboratory load refinement: relation aggregation is limited to at most
two requested identities. Broad pages, favorites and economic batches retain
the primary batched relation strategy. The 250/500-client broad-join regressions
remain in the evidence and are not accepted as a scalable configuration.
