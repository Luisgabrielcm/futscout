# FC27 1199: completion of the male priority population

The approved population remains 19,258 real male players. The 568 retained or
non-priority male records, 2,328 female records and historical records are not
inclusion candidates in this operation.

The remaining 138 source memberships all refer to EA team 111592 (`NG - FA`),
league 382 (`Free Agents League`). National-team links are not professional
club links. No professional club is created or inferred. The import requires
the exact frozen source hash, priority decision, EA membership and absence of
a male-club source link. `Club.id` remains null; the existing constrained
`eaFreeAgentEvidence=CONFIRMED` marker describes Game membership only. It does
not establish Real unemployment. The Real presentation keeps the club unknown.

The existing staged import/economic/publication writers and independent reads
are retained. The 138 records comprise 113 outfield players and 25 goalkeepers;
goalkeepers receive native goalkeeper attributes without fabricated outfield
groups. FC27 salary references remain EUR/WEEK, contracts YEAR precision and
zero clauses UNKNOWN in both contexts. Real references retain their FC27 label.

Missing FutScout potential selections may use only the already registered E-v1
artifact e6971c191436110477728714cdd9f09648bf2c0d776b78aef63863092d21b216.
The bounded extension uses the existing fingerprint/model and at most 100
missing selections per serializable transaction. It never registers a model,
replaces a current selection, updates legacy Player.potential or changes market
values. Player state and model are checked in the transaction; conflicts roll
back the whole batch. An unknown commit response requires reconciliation,
never automatic replay. UI labels identify the result as a FutScout estimate.

Operational evidence is private under audit/output/fc27-completion-20261205:
frozen manifests, target attestation, preflight, write intents, atomic receipts,
independent reads and protected-table hashes. Secrets and player datasets must
remain outside the release bundle. Production before this operation is
21295bf07152e0bc7d47be5a56e3a74a36638a4e; its deployment is the application
rollback target. Application rollback does not delete players or history.

No migration, player deletion, Real club assignment or market-value overwrite
is required. Unknown photos, statistics, semantic roles and unvalidated market
values remain unavailable rather than being invented. Daily detection and the
fortnightly roster review retain approval-gated publication of future deltas.
