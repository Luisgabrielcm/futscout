# Incremental enrichment of FC27 1199 priority men

Scope: the existing 19,258 eligible male players. No player/club creation,
identity correction, market-value overwrite, economic re-extraction or migration.
The deployment before this operation is a5f6d4bee355255c624f4d9dd22870afd949e4b7.

## Reviewed evidence and missing-only writes

Official EA ability IDs explicitly encode a field and a single-bit mask:
`trait1_64` and `icontrait1_1` are evidence, unlike dictionary order or icon
appearance. The official cache contains 71 consistent IDs (36 normal, 35 Plus).
Existing PlayStyle definitions are reused by exact ID/code/name; none is created.
The native Squads 1199 bitfields remain the source, distinct from later ratings.
Existing player links are never replaced to conceal snapshot differences.

The reviewed plan contains 2,073 previously empty players and 3,195 links
(3,192 normal, three Plus). Twenty other candidates remain retained for a source
birth-date difference; no date or identity is changed. All-zero source flags
establish absence in those Game fields; unmapped bits remain unknown. Raw role
codes are not SDK enum ordinals: no role names/familiarity levels are invented.

API-Football season-2026 statistics are recovered from dated local responses and
roster caches, not new bulk requests. The reviewed plan has 314 missing
player/season/team/competition keys for 132 players. Existing unique API ID and
exact birth date are required. September/October collection dates are partial
snapshots, not freshness claims for December. Existing statistics remain intact.

`afstats-v1` identifiers carry collection time, provider player ID and full
source/data SHA-256 digests. The server verifies a canonical digest over every
persisted source scalar before granting the collection provenance and expanded
count metrics. Legacy updates invalidate that grant if any value changes.
Neither createdAt nor updatedAt is used as collection time. Legacy rows retain
their existing conservative projection. Pass accuracy, clean sheets and GK
fields lacking validated storage are not guessed or relabeled.

Four exact portrait URLs were supplied by existing identity-linked caches.
Bounded one-shot HTTP/PNG checks and visual review reject the generic silhouette;
only three portraits are candidates. No URL is invented from an ID. Existing
references are not replaced; the existing image renderer retains its fallback.

The three writers use bounded serializable transactions, expected identity and
state, unique-key checks, missing-only inserts/updates and read-back. The
operator pins input hashes, journals intent, publishes receipts atomically and
performs independent reads. An uncertain response stops its write lane for
reconciliation; it does not authorize automatic replay.

## Holds, quota and preservation

Frozen market models produced 6,282 experimental candidates and 1,063 domain
abstentions. None has the required cohort-quality approval and exact publication
hash grant. They remain stage-only/unpublished. The 11,911 displayed market
values and two held Current entries must remain unchanged. Game reuse of a
Real-world reference does not turn it into an original FC27 valuation.

The local API key currently reports Free/100 requests per day/10 per minute;
a single exact 2026 query is denied by the plan. The grouped collection needs at
least 226 requests plus pagination (proposed ceiling 500 pages +16 fallbacks).
No paid plan is purchased and no bulk collection is run. The project-level
Production environment checked from an env-free directory contains no separate
API-Football key; local dotenv loading is not proof of Production configuration.

Operational receipts, source hashes, private player plans and protected-table
digests remain under audit/output/fc27-enrichment-20261205, excluded from the
release. Existing salaries, contracts, clauses, market values, potential,
attributes, identities, memberships and historical records are protected.
Daily detection and fortnightly review remain approval-gated and unchanged.

Rollback promotes the previous deployment; it does not delete player/history
rows. New style/statistic IDs and prior photo values are enumerated in receipts
for a separately checked, CAS-bound withdrawal if needed. No automatic data
rollback is performed.
