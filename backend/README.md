# AOSMM Step 18 — local administrator authentication and user management

This module extends the verified Step 17 SQL Server database foundation. It does not reset, recreate, seed or migrate existing browser content. The initial migration remains unchanged.

## Local configuration

- Windows 11; SQL instance NAIS\SQLEXPRESS02, TCP 127.0.0.1:14330, AOSMM.
- Node 24.7+ (native Argon2id), npm 10+, Prisma and MSSQL adapter 7.10.1.
- Backend default 127.0.0.1:4000, frontend explicit local port 5173.
- The existing ignored `.env` keeps its database credential. The installer generates a separate random 256-bit JWT key. No credential is stored in Git or the ZIP.
- Cookie transport is HTTP **only on loopback**; HttpOnly, SameSite=Strict, exact Origin checks and mandatory custom request header guard unsafe requests. Remote deployment is intentionally unsupported; requires HTTPS, Secure cookies, certificate validation, distributed rate limits and further hardening.

## Security model

Administrator is provisioned locally through masked PowerShell prompts; the CLI will not overwrite an existing administrator or promote a staff account. No public registration. An administrator creates enabled staff with temporary passwords; staff must replace them before privileged use. Reset or disable revokes all staff sessions. The admin cannot be disabled or promoted/demoted through the application. Administrators and staff can change their own password and revoke their own sessions.

Passwords use native Argon2id with 64 MiB, 3 passes, 1 lane and random 16-byte salts. A 12-character minimum and 256 UTF-8 byte maximum apply. Five consecutive failed attempts lock the account for 15 minutes; a loopback IP rate limiter further restricts login attempts. Unknown accounts require the same KDF work. Access JWTs use HS256 with restricted issuer/audience and 15-minute life; access tokens are in browser memory only. Refresh tokens are cryptographically random opaque 256-bit credentials, stored as SHA-256 digests; current token rotation and spent-token history are transactional. Refresh replay revokes its session, including associated access JWTs. Absolute 7-day session lifetime. Logout, own-session revocation, password change, and staff suspension are checked against SQL on every authenticated request.

The database account has table-scoped privileges; no DDL, publication-job modification, audit UPDATE/DELETE, or approval UPDATE/DELETE. Auth actions and audit inserts occur in one SQL transaction. Audit list contains latest 200 events. Spent token and audit retention are indefinite in this module: operational retention and cleanup should be planned later. Security is for a trusted local Windows account; a person with OS access to ignored .env or browser IndexedDB is outside the web-auth trust boundary.

## Content and approval boundaries

Existing content, media, calendar, analytics and settings are browser-local records and not migrated into SQL. All application routes require authentication; administrator screens and decisions additionally check role at the API. Browser drafts remain shared within the same browser profile, not isolated between staff. The administrator can inspect existing local previews and record an exact local revision fingerprint (including ordered media file hashes) as a SQL audit receipt. Local statuses remain planning records, NOT SQL PublicationJob authorizations. A lost browser commit may leave an audit receipt; retrying the same decision and fingerprint is idempotent. Changed content requires renewed review. SQL revisions use existing ApprovalDecision rows, checked by current administrator identity, latest revision and non-archived post; SQL media approvals are refused until secure media preview is integrated. Existing older browser approvals remain visible historically and are never usable for publishing.

No real publisher exists in this step. There is no publish endpoint, social API access, registration endpoint or app INSERT permission on PublicationJob. Future publishing must independently validate the current SQL revision, latest administrator decision, schedule, media and pause state, and use a separately scoped worker; never trust local statuses or planning receipts. Content ownership, shared multi-device media storage, and server-side staff data isolation are later modules, not implemented by this local auth-only step.

## Commands

Run after the installer:
- `npm run verify`: config, Prisma validate/generate, lint, source and API checks, Node tests, diagnostics.
- `npm run dev`: starts loopback API.
- `Test-Step-18.ps1`: includes frontend browser regression and real SQL/HTTP checks using masked local input.
- Never use `prisma migrate dev`, `db push`, or `migrate reset` against AOSMM.

The existing /health, /ready, /capabilities and /openapi.json paths remain. Readiness deliberately reports 503 until a future real publishing worker exists. New auth/admin APIs are documented in OpenAPI and docs/step18-api.md.

## Step 19
The authenticated SQL-backed content/media workspace is documented in [Step 19 workspace](docs/step19-workspace.md). Run the consolidated installer on the existing Step 18 database; never use migrate reset or db push. Run `npm run verify` for offline tests, and `npm run workspace:live` with administrator credentials passed securely on stdin by the installer. Actual publishing remains disabled.

## Step 20 — Scheduling queue
The SQL-backed approval-gated queue now plans one record per approved platform target. The local backend scans in persistent bounded batches; administrator pause/resume is shared across browsers. No external publishing or paid API access is enabled. See [Step 20 queue architecture and API](docs/step20-queue.md). Run `npm run verify` for offline verification; the Windows installer performs the authenticated live SQL checks.

## Step 21: social account connectivity
Version 0.21.0 adds a protected read-only Meta identity connector and
encrypted local credential slots, with assisted manual publication
preparation for TikTok and X. No external publishing is enabled. See
[Step 21 architecture and account setup](docs/step21-social.md).

## Step 22: controlled publishing execution
Step 22 adds a durable, explicit per-target authorization/dispatch ledger.
Supported Facebook and Threads posts can make one authorized external
request; Instagram and unsupported media have a tracked manual fallback.
Older unarmed approvals do not dispatch automatically. New administrator approvals arm only eligible reviewed destinations in the same transaction. See [execution workflow and safety
model](docs/step22-execution.md).

## Step 23
See [social analytics and reporting](docs/step23-analytics.md). Run npm run analytics:live using existing administrator JSON on stdin, or Test-Step-23.ps1 for all checks.

## Step 24
See [local workflow automation](docs/step24-automation.md). n8n is optional; the application defaults to disabled notification delivery.

## Steps 25–27
See [local release, AI, reliability and integration](docs/steps25-27-final.md).
Run `npm run verify`; the Windows installer also runs `npm run ai:live` with the existing administrator via standard input. No credentials are committed. No public deployment is authorized.
