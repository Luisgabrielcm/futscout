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
8. Dependency remediation is prepared in this candidate: Next/eslint-config-next 16.5.3, sharp 0.35.6, source-map-js 1.2.2 and semver 7.8.6; compatible transitive updates remove the remaining build-tool advisories. Narrow same-major overrides keep Prisma 7 while updating effect 3.20.0 to 3.22.1 and mysql2 to 3.27.0. The updated whole-lockfile npm audit returned zero findings. This is not a claim of exhaustive application security or clean final CI; fresh installation, generation, build and journeys must pass on the final SHA. No --force upgrade or major Prisma migration was used.

The analytics report deliberately rejects intervals exceeding 100,000 event/session/cohort rows rather than silently truncating a count. Larger-scale SQL rollups/load tests remain necessary before claiming capacity for 100k–1m active accounts. Account export streams owner-scoped measurement in 500-row keyset pages inside one read-only repeatable-read transaction, with backpressure and a completion/count/hash footer. Cancellation or a 55-second transaction timeout yields an incomplete/error response, never a successful truncated export. There is no invented historical analytics, retention observation, subscription or AI capability.

## Recovery

Before activation: nothing to roll back in Production. Keep the current public deployment and catalogue automation unchanged.

After a future admitted activation: stop new account/measurement/maintenance actions using their reviewed switches; preserve personal documents, operation receipts and account tables; reconcile any uncertain requests by receipt before retrying. Restore the prior code through the exclusive promoter. Do not drop tables or delete browser storage as a rollback shortcut. Provider database restore must be proven against the eventual dedicated account service, separately from the local dump rehearsal.

## Follow-up implementation and external setup

See `accounts-external-setup.md` for the free-only preparation selected by Luis. Google project/consent, verified public sender/domain and legal approval remain human-owned gates; no services or DNS were provisioned. Email templates are branded PT/EN without trackers, with first-party link checks. The controlled first-administrator bootstrap is disabled by default and requires independent server authorization, verified email and fresh MFA; six disposable-database controls cover rejection, concurrency, injected rollback and receipt reconciliation. The retention executor is dispatch-only, persists intent, observes receipts before and after its sole POST, and never automatically resends an uncertain write. Its hosted schedule is not enabled or claimed as proven.

CI 53035124792: validate passed; profile-readiness hit its five-minute job limit after eight 30-second global-search failures. The offline browser bundle lacked definitions for newly imported account feature switches, and the growth fixture lacked the newly imported useRouter adapter. Both adapters were corrected without changing application timeouts or weakening assertions. The affected 26 Chromium growth/search/interaction journeys passed locally; comparison journeys and final CI are tracked separately. A disk-full interruption of an attempted full local suite is not an approval.

Session lifetime is an absolute maximum of 30 days: automatic sliding refresh is disabled in Better Auth. A new authenticated sign-in creates a new session rather than extending a previous one indefinitely. The isolated security test shortens an existing session, proves ordinary reads do not extend it, expires it, rejects its cookie and requires authentication for a new session. No existing Production sessions were changed.
