# Public read latency and statistical reuse

Targets remain first content below 2 s, comparison/search near 1 s and recurring navigation below 500 ms. Report hosted server response, completed streamed content and browser readiness separately. A new browser does not prove a cold server.

All consumers keep the shared real-statistics reader. Every request reads current persisted rows and filtered roster entries. Only the pure view is reused by player identity, birth, full source rows, exact serialized source digests and collection dates. Edits, deletion, source replacement and rollback change the key immediately, without relying on a TTL or updatedAt alone.

The bounded per-instance LRU retains at most 256 derived entries / 1 MiB of serialized views, not raw provider payloads. Unrelated players and economics do not invalidate the view. Outputs are cloned/frozen. This is not a persistent or distributed materialization.

The Real profile retains its original acquisition order and authenticated membership resolution. An experiment that parallelized context and statistical reads did not pass capacity checks; that scheduling change is not shipped. The public runtime reuses the existing physical pool across chunks, with unchanged limits, credentials, read-only policy and idle-transport verification. It never uses DIRECT_URL.

## Rejected relation aggregation experiment

Commits 1e049fb through a25e1b2 measured fewer SQL round trips with an isolated generated relation-join reader, but mixed hosted and load tests did not establish a safe global improvement. Both broad and bounded variants are rejected from this release. Restore the original primary reader, generator and caller-owned snapshots. Do not reintroduce this experiment based only on isolated query timings. Prior code, parity proofs and failed measurements remain in Git history and operational evidence.

No migration, economic value, layout, source policy or writer behavior changes. Publish only through the exclusive promoter, durable journal and rollback. Preserve failed samples and distinguish laboratory memory/CPU limits from hosted capacity.
