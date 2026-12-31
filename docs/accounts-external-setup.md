# Account activation: external configuration and responsible-person actions

Status: preparation only. Nothing below is a declaration of configured services, legal approval, a hosted Preview or Production activation. Luis selected **free preparation, no purchase and no DNS modification** on 31 December 2026. The public Gmail contact is neither an SMTP credential nor authorization to send as that address.

## Free private rehearsal

1. The responsible person creates a Neon Free account/project, or grants access to an existing authorized workspace. Create an **accounts-only** project, with isolated Preview and future Production branches. Do not connect to the sports catalogue project. Use the provider's role manager for distinct migration and runtime roles; runtime needs only the account tables/sequences and the reviewed identity-reading function. Attest provider identity, TLS, least privilege and actual restore before activation. A local restore is not provider restore evidence.
2. Create a Google Cloud project owned by the responsible person, then Google Auth Platform → Branding/Audience/Clients → Web application. Use Testing for the private rehearsal and explicitly add the test account. Request only `openid`, `email`, `profile`. The Preview redirect is **the protected Preview's exact HTTPS origin + `/api/auth/callback/google`**; do not add wildcards or guess an origin before a deployment exists. Use a separate client for Production, with `https://futscout.vercel.app/api/auth/callback/google`. Configure the authorized JavaScript origin if the console requires one. A Google sign-in/consent step belongs to the human account owner; no personal Google password is requested.
3. Create a Resend Free account. With its test `onboarding@resend.dev` sender, delivery is limited to the account's own verified recipient. This can prove private delivery, **not public registration delivery**. SMTP is `smtp.resend.com`, port `465`, username `resend`; put the scoped API key only in the sensitive `SMTP_PASS` field. Disable tracking. No domain purchase or DNS change has been made or approved.
4. For public sign-up, choose and authorize a domain/sender, then verify it with the provider's exact SPF/DKIM/DMARC instructions. This is a separate indispensable decision: a free test sender cannot deliver account emails to every visitor. Do not work around that restriction with the public Gmail address.

Sources checked 31 December 2026: [Neon pricing](https://neon.com/pricing), [Resend SMTP](https://resend.com/docs/send-with-smtp), [test-domain restrictions](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain), [Google web-server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server). Neon Free advertised 1 GB/project, 100 CU-hours/month and limited restore history (up to six hours or 1 GB of changes). These are rehearsal allowances, not a proven production capacity or backup SLA. Resend's free daily allowance was 100 messages; verify the account's actual dashboard limits before testing. No paid tier is authorized.

## Secret placement

Use Vercel → FutScout project → Settings → Environment Variables, **sensitive, Preview target restricted to the account branch**. Keep all activation flags off until the real-provider gates pass. Never put values in an issue, PR, artifact, command line, console output or chat. Production configuration is separate; do not copy catalogue credentials or use an administrative role as runtime.

| Variables | Source / purpose |
| --- | --- |
| `AUTH_DATABASE_URL` | Accounts-only pooled runtime URL, restricted role |
| `AUTH_DIRECT_URL` | Accounts-only migration URL; administrative operation, not public runtime |
| `AUTH_DATABASE_FINGERPRINT` | Independently observed system/database identity hash |
| `BETTER_AUTH_SECRET` | Securely generated per environment, at least 32 characters |
| `BETTER_AUTH_URL` | Exact attested HTTPS origin, no path/query |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Environment-specific Google Web client |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `AUTH_EMAIL_FROM` | Authorized transactional sender |
| `ACCOUNT_CONTROLLER_NAME`, `ACCOUNT_PRIVACY_CONTACT` | Public legal identification/contact, not secrets |
| `ACCOUNT_LEGAL_REVIEW_VERSION` | Set to the reviewed document version **only after express legal approval** |
| `ACCOUNT_MAINTENANCE_ENABLED`, `ACCOUNT_MAINTENANCE_SECRET` | Dedicated maintenance identity; never catalogue-writer credentials |
| `ACCOUNT_ADMIN_BOOTSTRAP_ENABLED`, `ACCOUNT_ADMIN_BOOTSTRAP_EMAIL`, `ACCOUNT_ADMIN_BOOTSTRAP_SECRET` | One-time controlled first-admin authorization; default disabled |

## First administrator

Do not pre-create Luis's password or promote an email string at signup. Luis registers/verifies the approved address and enables TOTP, retaining his own backup codes. The controlled administrator channel then sends a same-origin request to `/api/account/admin/bootstrap` with his actual authenticated session, recent MFA proof and the separate server-authorized bootstrap secret. Approved email is `luismagosso63@gmail.com`; no address-based public elevation exists. The transaction serializes first-admin creation, refuses an existing administrator, writes an audit receipt with the role, and reconciles the same operation without a second elevation. Disable the bootstrap switch and rotate/remove its secret after independent confirmation. No real administrator has been created by this rehearsal.

## Retention executor

`account-retention.yml` is **dispatch-only**, gated by `ACCOUNT_RETENTION_PREVIEW_READY`, using protected `account-maintenance-preview`. Configure its dedicated origin/secret only after admission and remote fingerprint checks. It persists intent before the sole POST; the operation UUID is stable across reruns of the same GitHub run. GET observes the durable receipt before/after; uncertain results never cause an automatic second POST. This executor cannot write sports data. Prove hosted dispatch, exclusivity, retained receipt, lost-response reconciliation and the actual provider's backup expiry before proposing the daily schedule. There is no Production cron in this candidate.

## Legal approval and remaining human actions

Review `docs/accounts-legal-draft.md` with the actual provider regions, processors and retention/backup policy. Confirm whether “Luis” is adequate controller identification or supply the correct legal identification; no surname, address or CNPJ is invented. Approving code is not approving the legal drafts. Remaining human-owned actions are provider account/Google consent, authorization of a public sender/domain, and express approval of the final documents. No credentials should be sent in chat.
