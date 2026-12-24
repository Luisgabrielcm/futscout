# Directed LIVE_FOOTBALL recovery

Code preparation only, based on public 22f9958. No data publication or environment change.

Five legacy estimate review decisions remain in publicationHolds.json. Only exact independently checked LIVE_FOOTBALL State hashes supersede those reviews. Identity, source, old decision hash and activity holds remain enforced by reader, filters, ordering and CAS selection. Other hashes and provider states remain held.

Deployment and subsequent data publication require final owner authorization, a fresh targeted Production preflight and protected-hash comparison. Preserve all current private release settings and existing data. Never promote this code together with unrelated beta-next changes.

The existing local CAS selector is included as the writer dependency, preserving admission, ownership, independent reconciliation and rollback. No API, database or cron is activated by deploying this code.
