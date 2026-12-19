# Step 22 — Publication execution and durable history

## Safe default

Step 21's existing approved records, connections, credentials, media and database
are preserved. The migration only adds PublicationDispatch; there are no
automatic authorization rows. No existing approval starts external publishing.
An administrator must separately authorize **each exact approved platform
target** after inspecting the caption, media, scheduled time and verified
destination. A target that is already due may publish immediately after
confirmation. There is no global enable switch and no paid API.

## Connector coverage for the current local-only deployment

| Destination | Actual authorized execution |
|---|---|
| Facebook Page | Text posts or one approved local JPEG/PNG photo (up to 4 MiB), with caption. |
| Threads | Text-only post, up to 500 characters, using Meta's text auto-publish operation. |
| Instagram | Tracked manual handoff until approved public media delivery is configured. |
| TikTok and X | Tracked manual handoff; no restricted or paid API. |
| Other media formats, multiple images, video, stories, reels | Tracked manual handoff, never silently drop approved assets. |

Facebook and Threads must first be linked and identity-verified using Step 21
Settings > Social Accounts. The tokens also require actual publishing grants
from the official developer app (Facebook Page pages_manage_posts,
pages_read_engagement, pages_show_list and CREATE_CONTENT task; Threads
threads_content_publish and threads_basic). Provider app review, account
permissions and restrictions may apply. Identity verification alone does not
verify publishing scope. Replacing or rechecking a token changes its version
and invalidates an outstanding authorization. Do not share the token in chat.

Official provider documentation:
- https://developers.facebook.com/docs/graph-api/reference/page/feed/
- https://developers.facebook.com/docs/graph-api/reference/page/photos/
- https://www.postman.com/meta/threads/request/34203612-1087ee19-4109-400d-8089-db9ed0a3d8f1
- https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing/

This installation binds to localhost and does not expose media publicly.
Do not add a public tunnel or make the authenticated API public merely for
Instagram. A later reviewed media-delivery module can support authenticated
uploads and short-lived public delivery links for approved assets. There is
no Instagram media connector in this version, by design.

## Workflow

1. Create content and submit it for approval. Approve it through the current
   administrator approval workflow. Open Publishing Queue.
2. Open Publication details for the exact destination. Verify the rendered
   caption, filenames, actual account ID and due time. For an eligible
   Facebook/Threads target, choose Authorize scheduled publication and confirm
   the actual external action. A due post may be sent on the next worker tick.
3. Keep the backend running. Every ten seconds a single worker scans up to five
   due authorized rows. Pausing the shared queue blocks new dispatch; cancellation
   works only before the durable claim. Once a provider request begins it cannot
   be undone by pausing, editing, logout, or stopping the process.
4. Refresh status. A provider-confirmed ID is stored in the ledger and appears
   on the queue row's Publication details. The top-level content status remains
   an approval/scheduling status because a post can have multiple destinations.
   No metrics or aggregate publication analytics are fabricated.
5. For manual publication select Reserve manual handoff when due. This
   permanently prevents direct execution for that target. Download approved
   files, copy the caption and use the official site. Recheck approval/pause
   before publishing. AOSMM cannot control or observe an external manual
   submission. Record the real platform post reference only after posting;
   the receipt is labelled as administrator-reported, not verified.

## State model and failure handling

- No row: approved queue plan has not been authorized.
- ARMED: explicit administrator approval to send once; future due/pause guard.
- BLOCKED: local preflight failed before any provider write; review cause,
  refresh and authorize again if still approved. Examples: revoked identity,
  changed credential version, disabled administrator, altered media, expired
  promotion, amended content. Do not automatically retry.
- CANCELLED: administrator cancelled before claim; may authorize again.
- SENDING: durable claim made before network call. This includes an interrupted
  attempt following crash. **Never retry or switch to manual publishing.**
- UNCERTAIN: no verified provider response or commit was lost; check official
  account and audit before taking any action. Never retry or manually duplicate
  the same target. No auto-retry even on a provider error.
- PUBLISHED: API returned an expected post ID and SQL outcome was committed.
- MANUAL: reserved manual workflow; nothing confirmed published.
- MANUAL_RECORDED: administrator reported actual publication, not provider-verified.

The queue target is the unique primary key and foreign key to the existing
approval-bound QueuePlan. The original PublicationJob/Attempt tables remain
unchanged and unwritable; PublicationDispatch is the new per-target execution
history, not a fabricated legacy record. A separate claim transaction commits
before network I/O. The final non-retrying serializable transaction rechecks
latest revision, approval, due time, expiry, pause, authorizing administrator,
credential version, provider identity and media SHA-256. It holds read locks
while the one bounded POST is in flight, so changes may briefly wait or fail.
A crashed SENDING row is intentionally not reclaimed. This is conservative
at-most-once dispatch, **not provider-guaranteed exactly-once delivery**.
Create a new revision only for genuinely new content, not to evade uncertainty.

Bearer credentials are decrypted only server-side from Step 21's vault;
fixed official HTTPS endpoints, bounded responses, no redirect or raw provider
error leakage. Facebook uses /v26.0/{id}/feed or /photos; Threads uses
/v1.0/{id}/threads with media_type=TEXT and auto_publish_text=true. Real
provider permissions/responses require separately authorized live testing.
No external network call is made by installer or tests.

## API
All protected with administrator role, valid session and existing CSRF
requirements, strict JSON, optimistic versions; no client-supplied URL/token.
- GET /api/v1/execution/{targetId} — per-target history, caption, current guard.
- POST /api/v1/execution/{targetId}/authorize — version, connectionVersion,
  expectedAccountId, confirmation=AUTHORIZE_PUBLICATION.
- POST /api/v1/execution/{targetId}/cancel — version.
- POST /api/v1/execution/{targetId}/manual — version.
- POST /api/v1/execution/{targetId}/manual-receipt — version, actual post
  reference, confirmation=I_PUBLISHED_MANUALLY.
Legacy manual prep directs production users to the tracked path.

## Backup protection

Never restore a pre-Step-22 database after any dispatch is recorded: it
could erase proof of external publication, including ambiguous attempts.
The installer rollback and manual rollback refuse when dispatch rows exist.
Do not alter the ledger to bypass this guard. Obtain reviewed recovery that
preserves the ledger when needed. Restoring SQL cannot retract a published
external post.
