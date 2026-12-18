# AOSMM Step 17 — SQL Server database foundation

This is the second backend module, based on the verified Step 16 package. React and all local browser records remain untouched. No actual user account, OAuth token, publication, media or social metrics are created. The backend stays loopback-only on port 4000, and authentication and publishing remain disabled.

## Database connection

- New dedicated instance: `NAIS\SQLEXPRESS02`; TCP `127.0.0.1:14330`, named database `AOSMM`.
- Prisma ORM and SQL Server adapter 7.10.1; lockfile included.
- Windows-integrated admin provisioning is performed only on the exact verified instance. Fresh database and both login names must be absent.
- SQL Server creates two native `.bak` backups (empty-before-migration and after migration) in its default backup directory; each is checked using `RESTORE VERIFYONLY WITH CHECKSUM`. This is a media verification check, not a full test restore.
- A temporary database-scoped migration login is removed once migrations are applied. The final `aosmm_app` login can only read `dbo.SocialPlatform`. Future modules will explicitly grant permissions necessary to their features.
- The installer generates a random password in the ignored local `.env`. Never print or commit it. Database communication uses encrypted TCP with a trusted local self-signed certificate exception, only on loopback; certificate identity validation is required before any network deployment.
- Database models use UTC timestamps and referential constraints. Prisma SQL Server does not natively map a Json field; optional JSON strings are validated by SQL CHECK constraints.
- Publishing job rows require an approved decision belonging to the exact revision and compatible target/account platform. Future application services must additionally enforce administrator roles, approval freshness, revocation and scheduler checks. There is no write or publish endpoint now.

## Commands

Run from installed backend:
```powershell
npm run verify
npm run db:verify
npm run dev
```
`verify` includes offline Prisma schema validation/client generation, ESLint, JavaScript build/import checks, Node tests and HTTP diagnostics. `db:verify` performs real live database, privilege and HTTP checks. Do not use `prisma migrate dev`, `db push`, or `migrate reset` on this database. The initial migration was generated with Prisma migrate diff and includes explicit SQL constraints. Future migration modules must keep these constraints intact. `db:deploy` and `db:status` are for controlled provisioning with the temporary migration URL, never the runtime application login.

- `GET /api/v1/health`: actual running process (200).
- `GET /api/v1/ready`: actual database status; expected HTTP 503 until authentication and publication prerequisites exist.
- `GET /api/v1/capabilities`: five planning platforms, disconnected; X manual only.
- `GET /api/v1/openapi.json`: API contract.

Next: Step 18 — implement administrator bootstrap and authentication without public signup. Staff roles are reference data only. No user exists yet.
