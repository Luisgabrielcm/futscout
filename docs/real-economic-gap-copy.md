# Real economic gaps — frozen Game references

Base: Production `d497a2e67caebdbe82727bb57763dfd689ae7311` (includes the 1,758 market-estimate authorization).

This release adds only missing Real salary/contract cells for 276 exact player/EA identities, using values rendered by the published Game component. It does not create REAL_WORLD states, verify real contracts, or write any database table. The original state IDs, hashes, provider metadata, units and precision are retained server-side. References are frozen, not recalculated or refreshed from mutable Game values.

Counts: salary 276; contract 276; market value 0; release clause 0. There are no positive clauses in this approved subset. The same market-current reader serves both contexts; 23,555 visible Game valuations are already visible in Real. No market-current change is needed.

Existing Real cells and existing owner sections win separately, including zero, explicit NO and owner-owned empty sections. A later eligible Real value replaces the reference naturally. All Game reads and presentation are unchanged. No CSS, layout, labels, indicators, migrations, environment-variable changes or data writes are included.

539 other potential reference profiles remain excluded: automatic approval rejected the generator for those without a validated FC27 Game view. No research record is imported by this release.

Validation: nine new tests plus nineteen focused existing tests pass (28 total), TypeScript, general lint and isolated webpack build pass. One additional existing batch-reader test fails before this release too because its mock omits `fc27PriorityPolicy`; no production reader is changed to satisfy it.

Deployment gates: confirm current public SHA, source-state values, all current records, and owner/research records unchanged; deploy this exact commit with existing Production configuration and `--prod --skip-domain`; check anonymous API rejection, catalogue, unchanged Game/Real values and newly filled values in PT/EN; promote the same deployment only after passing.

Rollback: restore previous deployment `dpl_7baMtVVoS2BHa5doYsfEHLSaiPmn`. No database rollback is required because no database writes occur. Its authenticated roster root remains compatible (`45935732…cd118`).
