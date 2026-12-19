# Step 20 — Approval-gated scheduling and publishing queue

This module plans publication, not external delivery. It creates no social accounts, external posts, impressions, or publication jobs. Five platforms are supported for planning; X remains manual-only. No paid API is used.

## Workflow
1. Staff or admin prepares a draft and submits it. A pending or rejected revision cannot have a queue plan.
2. The administrator's approval of the latest immutable revision creates one plan for every selected platform target in the same serializable SQL transaction.
3. Schedule timestamps are stored in UTC and shown in Dubai time. Immediate plans use the recorded approval time. Promotion expiry is checked before readiness.
4. A local worker scans approved posts in bounded batches of 20 every ten seconds while the backend is running, using a persisted cursor. It backfills existing valid Step 19 approvals. The administrator can scan the next batch manually.
5. Editing, rescheduling or archiving invalidates previous active plans atomically with the workspace action. An expired plan stays terminal. A different revision needs a fresh approval; records are not physically deleted.

| State | Meaning |
| --- | --- |
| WAITING | Approved, due time in future |
| DUE | Due; an authorized external connector is still required |
| PAUSED | Shared administrator pause is active |
| MANUAL_REQUIRED | X target is due; no automated X publishing |
| EXPIRED | Promotion expired; no longer eligible |
| INVALIDATED | Current revision no longer matches the approved plan or the post is archived |

The GET endpoint calculates effective readiness from the current revision, shared pause and server time. The stored state catches up on subsequent scans. Historical expired rows remain evidence, even if the effective display subsequently becomes invalidated. Queue listing is paginated by immutable target ID; page counts and filters cover only the loaded page, not all stored records.

## Security / persistence
- QueuePlan has a unique per-target primary key, composite target identity FK and composite approval FK requiring APPROVED for the same revision. Plan identity is immutable to the runtime SQL account.
- QueueControl is a single SQL row. Its version rejects stale admin pause commands. Background scan updates do not change the pause version.
- RBAC is checked in the HTTP middleware and inside SQL transactions. Writes require the existing CSRF boundary. Queue changes and admin control actions are audited.
- The application SQL user can read and insert plans, change only state fields, and cannot delete plans or create PublicationJob records.
- No external dispatch, retry of external requests, token storage, account OAuth, or publish endpoint is implemented. These require future authorized social integrations. The server remains loopback only.

## APIs
- GET /api/v1/queue?limit=50&cursor=<target-id> — admin read, paging, control and effective state.
- POST /api/v1/queue/control — strict JSON { "paused": true, "version": 1 }.
- POST /api/v1/queue/reconcile — empty JSON object, bounded scan.

The installer rehearses the additive migration in the real SQL Server inside a rolled-back outer transaction, runs offline tests, deploys the migration, applies least privilege, runs actual authenticated SQL functional checks, and verifies before/after SQL backups. Diagnostic posts are archived for audit, not published. The live test requires the existing administrator's masked password; the automated installer rolls back on failure. A standalone live test creates diagnostic records; it must be run with the application offline, and should be reviewed if interrupted.

### Live diagnostic privilege fix
The restricted app login checks effective publication-write permissions without reading PublicationJob records. The Windows-authenticated installer checks the publication-job count before and after live diagnostics. Editing, reapproval and archive are separately identified, including sanitized codes on failure. No extra application database grants are needed.
