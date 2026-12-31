# Accounts, private workspace and measurement

Status: isolated implementation, activation gated by the controls below. Reconciled base: public SHA `aaa2ce1feed4278065cd2ee84b1d6f4a1013cfc9`, deployment `dpl_6EgwMuce8Memg4mwihMNvMNCvhAu`, observed 2026-12-31 20:36 UTC. Original base was `2d4a06ef289e954c5804328dc7c49620b1fec139`; the 21 club-history/trophy files through `5275763` and 13 subsequent nationality files were preserved. No catalogue migration or domain-data changes.

## Architecture decision

Use Better Auth with its maintained Prisma/PostgreSQL adapter, email/password, Google and two-factor plugins. Keep password hashing, OAuth state, cookie signing, verification and recovery tokens inside that library. Do not add an authentication proxy to public routes. A small client account boundary obtains a sanitized, private, no-store session projection; public layouts never read cookies or account rows on the server.

Use a dedicated PostgreSQL database and independently generated Prisma client (`prisma/accounts`). No fallback to DATABASE_URL or DIRECT_URL, no cross-database foreign keys, no catalogue write grants. Accounts, owner-scoped personal records, immutable operation receipts and security audit live there. Nonessential measurement is consent-gated, bounded and retained separately from catalogue data. Existing GA integration must not run a duplicate consent/event pipeline.

Public comparison and browsing remain anonymous. Only persistence actions require a session. An action intent is versioned, expiring, same-origin, tied to an idempotency key and retained across authentication. A successful server receipt, not a local toggle, proves completion. Existing browser data is offered for explicit, non-destructive import; it is never silently uploaded or deleted. Workspaces are partitioned by account; signing out cannot expose one account's local cache to another. Concurrent modifications use revisions and return a conflict, rather than last-write-wins replacement.

Ordinary accounts are USER/FREE. Administrative role and commercial plan are independent. No payment integration or AI calls. Administrative account analytics additionally requires MFA evidence and fresh authentication. Existing owner administration is preserved.

## Alternatives reviewed

Official references consulted 2026-12-31:

- https://better-auth.com/docs/installation
- https://better-auth.com/docs/adapters/prisma
- https://better-auth.com/docs/integrations/next
- https://better-auth.com/docs/concepts/session-management
- https://better-auth.com/docs/concepts/rate-limit
- https://better-auth.com/docs/concepts/cookies
- https://better-auth.com/docs/authentication/google
- https://clerk.com/pricing
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/manage-your-usage/monthly-active-users

Better Auth avoids a per-active-user authentication licence and keeps accounts portable. Infrastructure, email, backups, monitoring and maintenance still cost money. Clerk supplies a broader managed service but its pricing unit is monthly retained users, not total registered accounts; the reviewed Pro table lists 50,000 included and $0.02 per additional MRU before volume discounts. Supabase Pro starts at $25/month with 100,000 MAU and $0.00325 per additional MAU. Their quotas cannot be applied directly to registered-user counts.

Illustration assuming every registered account is active in a month, before taxes/add-ons/volume discounts: Supabase auth/platform starting arithmetic is $25 / $1,325 / $2,950 for 100k / 500k / 1m MAU. Clerk's simple undiscounted Pro arithmetic is $1,020 / $9,020 / $19,020 using the annually billed $20 base; actual volume-tier quotes differ. Better Auth's per-user software licence remains $0; deployment/database/email costs require measured usage and provider quotes, not a made-up all-in estimate.

Capacity planning must state active fraction, sessions per active user, operation rate, record sizes, email volume, region, connection pool and retention. For example, 10% MAU over 100k/500k/1m registered accounts means 10k/50k/100k MAU, not those larger billed counts. No capacity guarantee is made without load tests. Do not provision paid services.

An explicit sizing scenario, not a measurement: at 8 KiB of workspace JSON per registered account, 100k/500k/1m accounts hold about 0.82/4.10/8.19 GB of raw workspace payload, before accounts, sessions, indexes, WAL, replicas and backups. With 10% MAU, DAU at 20% of MAU and 20 personal writes per DAU per day, mean write rates are roughly 0.46/2.31/4.63 per second. Peaks, multi-tab conflicts, email delivery and analytics are additional workloads. These assumptions are not an infrastructure price or a tested throughput claim.

## Release gates / external configuration

Read-only Vercel key inventory found no accounts database, auth secret/base URL, Google OAuth client or transactional SMTP configuration. Never solicit secrets in chat. Configure secrets only through the provider's authorized sensitive-variable mechanism. Google callback must be exactly the admitted environment origin + `/api/auth/callback/google`; a verified transactional sender and functioning delivery are mandatory for verification/reset/deletion.

Privacy and terms documents are drafts for the responsible person's review; a legal-review version and controller/contact details are required before activation. Nonessential tracking remains off without consent. No partially functional authentication is published.

User supplied the public controller display name **Luis** and privacy contact **luismagosso63@gmail.com** during this task. Those public details appear in the draft notices; providing them is not treated as approval of the legal text. Actual controller identification, legal bases, processor regions/agreements and backup retention still require review. `ACCOUNT_LEGAL_REVIEW_VERSION` must not be set merely to pass readiness.

Required validation: isolated PostgreSQL migration and restore; password/email/Google flows; invalid identity/owner, CSRF, redirect, session revocation and MFA negatives; concurrent devices and import conflicts; action replay after lost response; cross-account cache isolation; analytics consent and deduplication; full public SEO/cache regression; PT/EN mobile/desktop; promoter admission and independent receipts.

Production migration must be additive in the dedicated account database, after fingerprint/backup/recovery checks and via the approved administrative workflow. Deploy disabled code before enabling only if this is an explicitly reviewed deployment stage; do not announce accounts as available until every journey passes. Rollback disables new account actions first, preserves all private records and receipts, and restores code through the exclusive promoter. Never drop account tables as a rollback shortcut.
