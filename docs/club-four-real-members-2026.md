# Four exact Real competition membership admissions, 2026

Append versions `api-football-323-2026-real-v2` and `api-football-307-2026-real-v2`. Retain all prior versions and their canonical hashes so selected historical publications remain readable.

| Provider league | Existing admitted members | Added EA / API identities | Next admitted members |
|---|---:|---|---:|
| 323/2026 | 7 | Odisha 113257 / 7177; Inter Kashi 131461 / 22595; Punjab 115202 / 3466 | 10 |
| 307/2026 | 15 | Abha 113058 / 2951 | 16 |

Membership uses existing exact local club IDs, EA IDs, stored API IDs, slugs and stored Game league IDs. No name matching, entity merge or Game/Real league decoupling is introduced. All four source IDs occur in the unchanged authenticated participant list, standings and fixtures; fresh authorized `leagues?team=<id>&season=2026` envelopes independently corroborate the edition. Source observation timestamps and raw envelopes are preserved; the new review time describes identity review only. All source participants remain in the table, including those without catalog profiles.

Punjab's historical decision `FUTSCOUT-REMAINING-CLUBS-20260925-v1` pins EA 115202, old API ID 7179 and corrected API ID 3466. The BLOCKED 7179 identity preserves that correction; it is not reactivated or confused with 3466. See `club-suspect-resolution-20260925.md` and `remaining-images-operational-execution-20260925.md`. No Registry or asset write is included, and the unexpected FA Trophy 47/England response is not admitted as a competition for Punjab.

Sporting Delhi 26963 remains excluded because VERIFIED Registry identity 7763/Hyderabad is unresolved temporally. Jamshedpur 3476 has no corroborated primary league edition; Whitecaps 8007 returned no 2026 edition. Neither is added. The unpublished two-China candidate is separate and is not included.

The former generic 'absent from source' reason was incorrect for the four: `sourceParticipants` contains objects with `providerTeamId`; all four were source participants but absent from the locally admitted member subset. The application readers and writer are unchanged. Publication still requires exact protected-file admission, the exclusive signed promoter, current heads and complete atomic dependent replacement.

No Player, player-club link, squad, Club, League, EA ID, Game league, economic value, schema, frontend or OIDC rule change is included. No new source API call is required or authorized by this release.
