# Accounts candidate — isolated validation and activation gates

This is a review candidate, not an account release in Production. Public browsing stays open. Both account and measurement feature flags default off. This exact development branch is excluded from automatic Vercel deployment so a draft push cannot publish a partially configured authentication surface. This does not change aliases, deployment protection or other branch rules.

## Preserved base and data

Reconciled with public commit `aaa2ce1feed4278065cd2ee84b1d6f4a1013cfc9`. All 21 club/history/trophy files through `5275763` and 13 subsequent nationality files are preserved. The original shared checkout was not edited. No writes, migrations, persistent variables or aliases were changed in Production. No EA/API-Football/AI calls or paid service provisioning were used for this implementation.

The account database is separate, has no Player/Club/League tables and has no catalogue connection fallback. The disposable local PostgreSQL 14.24 fixture was attested as `18bf84177a3278a1bd7d2f53452e111b876dbfcf1f9b934050d64c7b25554635`. Credentials and dumps stay outside the repository. Production PostgreSQL/provider recovery remains a separate activation gate.

Applied in the local fixture only:

| Migration | SHA-256 of exact SQL bytes |
|---|---|
| `20261231190000_accounts` | `7aadefdd656a9b2b69aa31b9178e9c2dc9e363764e3086c17ee9944f7cfcccbe` |
| `20261231194000_account_terms` | `6d3c5ca9ba86c7c393522d82997e4e27b21e87d0516b6d0b0cfb30993b82412b` |

Git attributes preserve these exact reviewed bytes. Ordinary catalogue migrations do not discover this separate migration directory. Account deployment must explicitly use `prisma.accounts.config.ts` against the attested dedicated database.

## Completed isolated controls

- Transactional personal workspace: lost response observed by another connection, same operation receipt without a second revision, altered idempotency payload rejected, injected rollback, two concurrent stale revisions admitting exactly one writer, owner-scoped reads.
- Shared database rate limiter: 12 concurrent requests across two Prisma clients admitted exactly five. Fixed a duplicate-primary-key race by using a distinct insertion ID while retaining the unique salted limiting key.
- Real Better Auth adapter: unverified-email login rejected; supplied ADMIN/PREMIUM fields cannot elevate registration; verification then login works.
- HTTP boundary: exact origin and bounded JSON object bodies, private/no-store responses, secure HttpOnly/SameSite cookies, credential fields absent from session JSON.
- TOTP: invalid codes create no administrative proof; valid verification creates proof tied to the rotated same-user session. Ordinary USER remains unable to access account analytics.
- Password recovery: one-use token, all sessions revoked; the custom landing removes the token from the password form URL and keeps it in a short-lived HttpOnly cookie.
- Analytics: private paths/query strings rejected, duplicate event ID counted once; counts distinguish measured browsers from actual accounts; incomplete cohort windows remain unavailable.
- Retention: injected failure rolls back; a successful cleanup and its durable audit receipt commit together; repeating the same ID observes the same receipt. Wrong maintenance bearer identity rejected. No scheduler was enabled.
- Recovery: dump restored into another disposable database; all 14 table counts and row-content hashes matched the same UTC capture. Source was unchanged during that rehearsal.
- Browser: real Next application at localhost, synthetic account, EN desktop/390px and PT/390px; login, menu, list creation, sign-out hiding account lists, protected new-list action resuming after login, EN→PT preserving the selected list. Independent SQL confirmed two distinct lists at revision 3 with three receipts. Existing user data was never used.
- Fixed the mobile dialog alignment/close target and a reproduced insertion-effect warning in the shared History API notifier. Ledger writes remain synchronous; React notification is deferred and coalesced. Navigation/scroll/disclosure tests pass.

Private local receipts are named `accounts-isolated-migration-receipt.json`, `accounts-postgres-controls.json`, `accounts-security-controls.json`, `accounts-recovery-receipt.json` and `accounts-visual-independent.json`. They are outside Git, contain no connection strings or credentials, and are not deployment admissions.

Commands:

```text
npx prisma validate --config prisma.accounts.config.ts
node --import tsx --test --test-concurrency=1 tests/unit/accounts/*.test.ts
node --import tsx tests/integration/accounts.postgres.ts
node --import tsx tests/integration/accounts.security.ts
node scripts/accountsRestoreIsolated.mjs
npx tsc --noEmit
npm run lint
node scripts/accountsBuildIsolated.mjs
git diff --check
```

The integration/recovery helpers hard-fence the disposable localhost identity and never load catalogue environment files. The visual helper additionally reads the already authorized isolated catalogue fixture. The build helper inherits neither database credentials nor API keys and exercises account client bundles while server activation stays off. Local disk/memory failures were recorded and not treated as passing gates; the constrained-disk mode disables only persistent Webpack compilation cache, not type checks or runtime caches.

## Gates still required before activation

1. Configure a dedicated Production account database and separate migration/runtime privileges through the authorized provider channel. Attest identity, backup and provider restore. Do not reuse the catalogue database or owner role as the account runtime.
2. Configure a real Google OAuth application and the exact protected Preview/Production callback origins. Rehearse real Google sign-in, conflicting existing email, explicit linking and provider failure. Dummy isolated provider settings are not evidence of this flow.
3. Configure an existing approved transactional sender. Rehearse actual verification, recovery, email-change and deletion delivery. The public privacy-contact address is not SMTP authorization or a sender credential.
   Confirm provider access-log/drain redaction for OAuth codes and verification/recovery URL parameters. Application diagnostics emit only stage/class/code, never request bodies, parameters, cookies or exception messages.
4. Review the draft Terms/Privacy documents, legal identity/bases, processors/regions, retention and backup expiry. Luis and `luismagosso63@gmail.com` were supplied as public display/contact details; this does not attest legal review.
5. Complete the remote protected Preview and remaining real-provider/end-to-end deletion/export, two-device and administrative UI checks. No hosted Preview or public account coverage is claimed here.
6. Admit and publish the exact reconciled code through the exclusive promoter only after all gates. Require actual REGISTERED/PUBLISHED receipts, independent alias/session/cache checks and zero sporting-data writes. Do not merge this draft as a partially working account release.
7. Admit the dedicated-account maintenance executor and prove its daily schedule before enabling optional measurement. Its authorization cannot write catalogue data. Keep AI, billing and premium activation disabled.
8. Resolve the inherited production dependency advisories before enabling authentication. The read-only npm audit on this candidate reported Next.js 16.3.4 (critical), sharp (high), source-map-js (high) and semver (moderate); npm recommends Next.js 16.5.3 for the framework advisory set. The public baseline lockfile already contains these packages/advisories and seven additional affected packages; no new affected package name was introduced by the account libraries. This is not a claim that the application is exploitable or that the affected code paths were tested. No exploit was attempted. A coordinated framework/transitive update and complete revalidation are required; no untested framework upgrade or Production change was mixed into the account rehearsal.

The analytics report deliberately rejects intervals exceeding 100,000 event/session/cohort rows rather than silently truncating a count. Larger-scale SQL rollups/load tests remain necessary before claiming capacity for 100k–1m active accounts. Account export streams owner-scoped measurement in 500-row keyset pages inside one read-only repeatable-read transaction, with backpressure and a completion/count/hash footer. Cancellation or a 55-second transaction timeout yields an incomplete/error response, never a successful truncated export. There is no invented historical analytics, retention observation, subscription or AI capability.

## Recovery

Before activation: nothing to roll back in Production. Keep the current public deployment and catalogue automation unchanged.

After a future admitted activation: stop new account/measurement/maintenance actions using their reviewed switches; preserve personal documents, operation receipts and account tables; reconcile any uncertain requests by receipt before retrying. Restore the prior code through the exclusive promoter. Do not drop tables or delete browser storage as a rollback shortcut. Provider database restore must be proven against the eventual dedicated account service, separately from the local dump rehearsal.
