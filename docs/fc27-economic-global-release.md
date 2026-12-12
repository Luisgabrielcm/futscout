# Global economic release — 2026-12-04

This release binds artifact `5be5df34dc256ab94cd529f39c34840b59eaacb58a609bcdf6fce3ee9c1355f1` without embedding private datasets. The owner declared the commercial issue resolved, reference `USER_DECLARATION_COMMERCIAL_ISSUE_RESOLVED_2026-12-04`; evidence type USER_CONFIRMED, not an independently inspected grant.

The server-only deployment switch `FUTSCOUT_FC27_ECONOMICS_ENABLED=1` is required. Its default is disabled. Add it only to the exact protected candidate after all staged observations are independently confirmed. Preserve every recovered private runtime configuration group; Preview is not an isolated database. Never publish or activate solely because this code builds.

The consolidated private manifest contains 46,168 player/context rows over a 23,084-player catalogue. Prepared salary references: Game 19,333, Real 16,966 (including 183 confirmed retirement zeros); contracts 18,686/15,603; positive clauses 102/169. These are projections, not proof of public rendering. FC27 identity-eligible sets are 18,037 Game and 13,990 Real; seven of the latter retain retirement zero rather than the game's positive salary. Previous references remain where no valid replacement exists. Source zero clauses remain UNKNOWN; contract fallback precision is YEAR.

4,047 individually unproven Real identities and 14 save/catalogue birth conflicts remain retained. They do not block eligible records. 3,817 source-only players (1,543 male, 2,268 female, six explicitly fictional) require a separate inclusion decision; no player creation is authorized by the import. The 5,033 catalogue players absent from the save retain existing information. November's 22,154-player Squads is represented only by the recovered archived summary, not a newly performed per-player join.

The economic writer's FC27 batch entry point stages at most 300 fields per transaction (54,111 total), with `selectCurrent=false`, expected canonical EA ID/DOB and artifact-bound idempotency keys. It uses Prisma createMany with read-back conflict checks; no manual INSERT, current selection, update/delete or automatic retry. It never updates market currents, catalogue attributes, identities, clubs or existing Real contracts. Execution requires a fresh protected before-image, durable transaction intent and independent confirmation; reconcile ambiguous request IDs before any further write. Keep the gate off until staging and the exact candidate's checks pass.

The eight private normalization amendments remain draft-only in this release. Original currency, values and provenance are preserved; they must not be advertised as newly published EUR-sortable amounts. Salary-reference totals include these existing monetary references. A future conversion envelope must bind exact player/EA/source/payload and the dated ECB evidence rather than rewriting original records.

The new bounded writer passed a six-field synthetic PostgreSQL test: repeat idempotence, independent read, rejected birth/authorization/current-selection requests, and full rollback for observation failure and conflicting request ID. This does not represent Production execution. The manifest's old execution-plan label `createEconomicWriter/applyBatch` was corrected in the final artifact to the actual `createPlayerEconomicWriter/createFC27StageBatchWriter` APIs.

Rollback restores the previous disabled economic deployment (`3bffd58bc5dd60625f28eda39ff55f753020d0ca` baseline); retain immutable staged history. Never roll back by deleting existing salaries or market values.

## Verified batch-read workaround

The identified Production server reports PostgreSQL 17.2. A same-snapshot proof over 1,000 player IDs returned 2,508 rows using the composite B-tree plan with player and field arrays, versus 2,682 using a sequential scan or an equivalent single-array predicate. Individual reads returned the complete triples. PostgreSQL 17.3 documents a related B-tree ScalarArrayOp omission fix: https://www.postgresql.org/docs/release/17.3/ . This is consistent with that issue; no index corruption or upgrade is claimed.

The reader avoids the second SQL array predicate and applies the identical three-field allowlist before grouping in memory. Player/provider/context/snapshot restrictions and every identity, artifact, status and metadata check remain unchanged. No index, server setting, migration or data was changed. Temporary planner settings used only for the read-only diagnostic were rolled back.

All 54,111 fields were staged and independently confirmed by writer candidate `007626c2e69f0f3d31d1ba76ffd6459028cb7be9`. The successor reader fix consumes the same immutable artifact; it requires no new import. Keep the original staging receipts and validate the successor's full reader coverage before promotion.

Game fallback contracts and clauses also respect the already approved Game-economics exclusion binding. Without an FC27 view, an explicitly excluded Game context shows unknown (`—`), preserving prior salary references and leaving all Real fields intact. This prevents 26 Real-only contract references from leaking into Game while retaining the 649 previously eligible Game contract references. Valid FC27 Game data still takes precedence. The same exclusion reaches profiles, cards and filters; native context reads in the filter path reuse its read-only transaction.
