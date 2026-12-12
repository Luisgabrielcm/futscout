# Production performance release — 2026-12-04

This selective release starts at Production source `766c629a855e878a5dfaf7a2cedcc79628d75cc8`.
It preserves the newer Production functionality instead of replacing it with the
older beta checkout. The original beta commits and unrelated local changes remain intact.

## Included

- Select the four Home rankings in parallel, hydrate each selected player once,
  preserve ranking order and PUBLIC visibility, and keep economics/assets live.
- Share Game and Real profile reads between metadata and page within a React render.
- Resolve club assets after ranking/pagination and group club ratings once.
- Share one browser storage listener per selection kind.
- Use the tested webpack build. Move the unchanged contract formatter to a pure
  module so a client import cannot pull in Node crypto.

There is no persistent cache activation, database migration, economic import,
new source activation, wage policy change, or market-value write in this release.
The transactional cache work remains prepared separately; the experimental
trigram index is not included or installed.

## Private configuration and rollback

The recovered full runtime reproduces the exact recorded configuration hash of
the current deployment `dpl_62ufpqYBhFzsEd7dKuzArc2wUaUu`. Its private value scope,
45-row GAME_ONLY wage transport, generic economics, JOINT, CLUB_CONTEXTS and Real
reader scopes remain byte-for-byte unchanged. The single private joint-reader
scope file is copied from the original deployment bundle and hash-verified. It
stays ignored by Git and is delivered only in the private deployment bundle.
Configuration recovery is DPAPI protected; no configuration values belong here.

Create a protected, unaliased Production candidate with the preserved runtime;
check anonymous protection, automated authenticated page comparisons, private
market controls and Game-only salaries before promoting that exact deployment.
Preview/candidate access uses the existing shared database and is not isolation.
Rollback promotes the prior READY deployment; no data rollback is needed.

## Economic gate and coverage

The owner authorizes operational use, but commercial rights evidence for the new
Economico A integration remains UNKNOWN. Under the owner's conditional instruction
on 2026-12-04, the new economic integration stays unpublished. No prior salaries
are disabled. In particular the 45 existing Game-only estimates remain present.

The separate frozen v2 preparation proves 10,883 additional Real identities by
exact official EA ID/DOB, without modifying identity records. It prepares 17,833
Game and 11,803 Real FC27 salary/contract references and preserves the 218 DOB
conflicts, 3,811 unmatched players and six fictional players without local rows.
These are prepared eligibility counts, not newly active Production coverage.
The old conditional beta-reader totals must not be reported as measurements of
the newer Production Research/Generic readers.

## Verification

The selective candidate passed the affected 25 catalog/profile/selection cases
(one fixture was updated to include the existing PUBLIC visibility requirement),
14 Research/Generic salary cases, TypeScript, targeted lint and whitespace checks.
The isolated full webpack build passed with dummy loopback URLs and no inherited
database credentials. No benchmark, extraction or full identity audit was repeated.
