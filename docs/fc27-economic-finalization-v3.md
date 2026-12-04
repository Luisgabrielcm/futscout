# Economic integration v3 — offline finalization

Prepared 2026-12-04. Production performance SHA `3bffd58` is preserved.
Rights remain UNKNOWN; runtime remains disabled. No database writes, identities
changed, new players created, migration, push or deployment occurred.

## Identity decisions

The scoped review reused the previous v2 identities, archived original sources,
official EA ratings and approved native squad identity bindings. It did not
download/decode another save or run the provider matcher.

- Of 6,030 prior Game-only matches, **898** gain prepared Real eligibility:
  81 exact-birth documentary cases and 817 explicit multi-signal decisions.
  The latter bind an official native EA ID, unique full name, exact documented
  club, playing role and an existing reviewed no-nationality-conflict result.
  The Game/catalog birthday is pinned; a documentary real birthday is not claimed.
  Previous membership-only observations are not themselves automatic approvals:
  all additional game-reference predicates must pass and receive a hashed decision.
- **5,132** remain held: 4,888 without reusable sufficient person-identity proof,
  77 with documentary birth disagreements, and 167 with membership-only or
  incomplete native binding. Unknown identity is not fictional identity.
- Of 218 birth conflicts, the official cache matches the catalog in 208. Exact
  save-name corroboration permits **204** source-date exceptions. Catalog and save
  dates are both preserved in v3 metadata; no DOB is rewritten. Four require an
  exact-name/documented-alias decision and ten lack cached official canonical-birth
  proof. The exceptions cannot waive a changed EA ID, current DOB or fictional flag.
- **3,811** source IDs do not exist in the frozen local catalog: 1,543 gender-0
  and 2,268 gender-1 records. The archived official ratings capture used gender 0;
  absence there does not disprove a female player's identity. There are no null
  EA slots and no exact normalized-name/DOB matches to the missing source players
  among the archived local labels. Creating new players or changing authoritative
  EA IDs is not an automatic consequence of this salary release.
- The six explicit youth/fictitious source records without local rows remain
  Game-only and uncreated. The 231+45 existing simulation references retain their
  Game-only scope, without classifying UNKNOWN identities as fictional.

The source-date exception has a distinct evidence hash and preserves canonical
identity. Its writer checks current EA ID and canonical DOB inside the transaction;
the reader requires the same proof metadata across all three economic fields.

## Coverage without double counting

These are **receipt-based offline projections**, not a fresh Production count.
Catalog denominator: 23,084. The source snapshot/binding remains that of the prior
preflight; the versioned v3 inputs additionally bind the archived reference sources
and retirement selection pins. A player contributes once per context.

| Prepared coverage | Game | Real |
| --- | ---: | ---: |
| Any known salary reference | 19,333 | 16,957 |
| Positive normalized EUR/week | 19,328 | 16,766 |
| Confirmed retirement zero | 0 | 183 |
| Previous reference with unnormalized units | 5 | 8 |
| Unknown | 3,751 | 6,127 |
| FC27 selected salary | 18,037 | 12,898 |

The Real identity-eligible FC27 set is 12,905; seven are replaced by confirmed
retirement zero in Real and retain their Game salary. A total of 183 retirements
are reused: 138 have scoped original-documentary evidence and another 45 reuse
the existing validated published Registry retirement decision. All bind the
published selection revision/payload hash to recheck before execution. The latter
45 references are not represented as newly audited original documents. No
retirement is inferred from save absence or an empty club.
1,294 previous references for players absent from the save are retained; that
group is not automatically labelled active, retired or real-identity-confirmed.
Game-only simulations are excluded from Real counts. The older optional wage
publication reader is not silently enabled, and the old conditional beta totals
are not substituted for this Research/Manual/Generic model.

Existing contract/clause records retain their respective provenance and precedence.
Fallback contracts are YEAR precision; positive source clauses remain game
references and source zero remains UNKNOWN. Existing market values, including
the 21-entry private scope, are not inputs to any wage replacement or write.

## Artifacts and repeatable command

Private inputs and exports are ignored under:
`audit/output/fc27-economic-preparation/final-identity-v3/`.
The initial collector checkpoints remain preserved. The final inputs have SHA-256
`4522d921cd27b9ecb88fa9cd7d9fb1d3317e1caf922397e8eeea2b1402cca1ef`.

```powershell
npx tsx scripts/finalizeFC27Economics.ts
```

The CLI reads only the frozen inputs. It writes the salary draft JSON/CSV, identity
decisions, birth exceptions, retirement references, unresolved queue and hashes to
an input-and-processor-hash-specific directory. A completed checkpoint is reused on rerun.
It creates no executable import commands and never fabricates a positive rights
decision to make the publication-gated writer produce commands. The legacy v2
preparer now stops rather than overwrite v2 checkpoints under a v3 policy.

## Before any future publication

1. Obtain the clearance described in
   [the commercial gate](fc27-economic-commercial-clearance.md). Owner operational
   authorization remains recorded but does not satisfy this separate gate.
2. Revalidate the manifest and exact canonical ID/DOB for the intended players,
   retirement selection revisions/evidence, current public economic heads and
   protected data. An older receipt is not an execution-time concurrency check.
3. Preserve all existing real contracts/clauses; prepare only stage-only FC27
   fields through the existing writer, no market/identity mutations. Each command
   must include expected EA ID and canonical DOB; a source DOB exception must
   retain both dates and the exact proof reference.
4. Retain durable intent and independent confirmation per transaction. Reconcile
   an indeterminate commit by request ID; do not retry blindly or auto-reverse.
5. Confirm all staged fields and protected data, then bind the approved artifact
   and enable in the validated code candidate based on the current Production SHA.
   Preview uses the existing database and is not isolation. Validate the public
   result before claiming these draft totals are active.

Economic rollback restores the prior disabled policy/deployment. Staged immutable
history remains; it must not delete previous salaries, select market currents,
rewrite DOBs or restore incorrect provider identities.
