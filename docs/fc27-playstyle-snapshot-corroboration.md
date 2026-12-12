# Corroborated Game 1199 PlayStyles for twenty retained players

Technical decision: retain the exact FC27 1199 Game references requested in the
owner's enrichment scope, while distinguishing them from a different official
ratings snapshot. This is not a new owner acceptance or a claim that the ratings
API currently supplies these styles. The coordinating decision reference is
OWNER_FC27_REMAINING_BLOCKERS_GAME_1199_CORROBORATED_PERSON_20261205.

The twenty source players have the same unique EA IDs as the existing catalogue.
Their full names reconstructed from the source firstname/lastname IDs and the
source playernames/dcplayernames tables match the official EA full names exactly,
without fuzzy normalization or catalogue-name fallback. Official EA birth dates
match the canonical catalogue dates in all twenty cases. The source 1199 birth
dates differ and remain preserved verbatim in the private evidence. No birth
date, identity, attribute or existing player record is corrected by this import.

The source has 29 normal PlayStyle relations and no Plus relation; the distinct
official ratings snapshot has explicit empty arrays. The chronological order of
these snapshots is not proven. The twenty native-source relations are therefore
published only with an explicit Game 1199 reference and unverified source date.
Existing 8,014 players' named styles are not replaced or relabeled.

The missing-only writer retains canonical identity/state CAS and exact existing
definition ID/code/name/level checks. A source birth difference requires exact
full-name, official/canonical birth and EA-ID corroboration, plus pinned evidence.
Relations carry an opaque snapshot ID bound to the specific player, style code,
level and evidence digest. The mapper grants the source label only when these
fields still match. Legacy replacement or changes to player/code/level cannot
silently carry the snapshot label to a different relation. There is no schema
change, new definition, birth update, existing-link overwrite or automatic retry.

Publish and validate the supporting code first. Then execute one bounded
transaction for the reviewed twenty players, with durable intent, independent
read-back of all 29 links, and protected-table hashes. An uncertain result requires
read-only reconciliation before any further write. Runtime APIs expose no import
endpoint or caller-supplied source URL.

Private evidence under audit/output/fc27-blockers-20261205/traits-portraits:
source20-names-proof.private.json SHA-256
65d549db68e75b6c0dba0fba103ba16517eccbce9ac288814318134a81e22580;
corroborated20-executable.private.json SHA-256
8bba5588f22dcfcbb614f954e33322210a3bf7f64e6b1513aad7196b0a3f250b.
Sources, both dates, empty official arrays, original proofs and per-player
corroboration are retained there; private datasets are excluded from deployment.

The 781 unknown-only records remain separate: four unassigned trait2 masks cannot
be named AI or PlayStyle by inference. All-zero non-null source fields establish
absence only in that source snapshot. Formation role/focus assignments do not
establish player familiarity, Role+ or Role++. No other enrichment is authorized
by this technical decision.
