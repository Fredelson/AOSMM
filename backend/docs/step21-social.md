# Step 21 — Social account connectivity and assisted manual publishing

## Scope and platform policy

One business account connection slot per Facebook, Instagram and Threads is
available to an administrator. This release authenticates **account identity**,
not publishing scopes, permissions, token expiry, insights, comments, or
provider app-review eligibility. It performs only fixed read-only identity
requests. Neither a verified identity nor manual preparation creates a
PublicationJob, posts to a provider, marks a post published or bypasses approval.
The existing five platform records and all existing post, revision, approval,
media, user and analytics records are retained.

| Channel | This release | Later work |
| --- | --- | --- |
| Facebook | Verify authorized Page token against expected numeric Page ID | Page publishing and insight permissions, actual approved worker |
| Instagram | Verify Unified Login token against numeric Instagram asset ID, or legacy Instagram Login token against expected username | Publishing eligibility, public media delivery and approved worker |
| Threads | Verify authorized token against expected username | Publishing permissions and approved worker |
| TikTok | Due approved revision can be prepared for handoff to official upload page | Manual publication; no internal Direct Post API enabled |
| X | Due approved revision can be prepared for handoff to official compose page | Manual publication; no paid API enabled |

There is no paid API, scraping, browser-driven login, password collection,
or automatic social publication in this release. Developer app registration,
authorization, permissions review and provider terms may be required for
the Meta connections. A local-only installation does not yet offer an OAuth
redirect callback. Obtain an authorized token using the official developer
tools for your own account; no public callback/domain is necessary for the
installation or offline diagnostics.

## First-time real account setup (after installation)

1. Start the frontend and backend; sign in as the existing administrator.
2. Visit Settings > Social Accounts. Existing planning handles remain local
   display preferences, not authentication. Do not enter tokens as handles.
3. Use your business's own authorized Meta developer app and official tools.
   Read the current provider documentation before granting permissions:
   - Facebook Pages: https://developers.facebook.com/docs/pages-api/
   - Meta Graph API Explorer: https://developers.facebook.com/tools/explorer/
   - Instagram Login: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/
   - Threads: https://developers.facebook.com/docs/threads/
   - TikTok Direct Post policy: https://developers.tiktok.com/doc/content-posting-api-get-started
   - X developer pricing: https://docs.x.com/x-api/getting-started/pricing
4. For Facebook, obtain the Page access token for the Page that you manage
   (not a personal-profile token), with identity access (the applicable Page
   permissions, e.g. pages_show_list / pages_read_engagement, depend on your
   app and ownership). Enter the numeric Page ID and token. For Instagram
   enter the exact numeric Instagram account ID and an authorized **Unified Login**
   system-user token with Instagram identity access. This checks the specific asset
   on graph.facebook.com/v27.0; the legacy Instagram Login professional-account token
   can still be checked by its username on graph.instagram.com. An unrelated Facebook
   Page token is not an interchangeable credential. For Threads use the actual
   username and an authorized Threads token with threads_basic. Request only the
   permissions needed for this step. This compatibility update adds identity verification,
   not Instagram automatic publication or Unified Login analytics.
5. Click Verify and connect. A matching provider identity becomes VERIFIED
   with its timestamp. A wrong token, unsupported identity, or mismatch will
   fail closed; a failed replacement does not overwrite the previous
   connection. App/access eligibility and provider endpoint details must be
   confirmed with your real developer account. Never paste tokens, provider
   passwords or auth keys into ChatGPT, screenshots, logs or GitHub.
6. Use Recheck identity to refresh verification; REAUTH_REQUIRED or
   UNAVAILABLE means the last check did not establish validity. Replace
   expired/revoked tokens manually through official tools; this release
   intentionally does not refresh provider tokens or claim token expiry.
   Disconnect locally removes the stored token and identity, not upstream
   grants. Revoke the token in the provider's dashboard if appropriate.

## Security model

BE API port 4000 remains loopback-only with existing JWT/session, RBAC,
CSRF and rate-limiting controls. The API returns metadata, never raw or
encrypted tokens. Tokens are input once, cleared from the form, encrypted
with AES-256-GCM, a random 96-bit nonce, and authenticated platform/account
binding. HKDF-SHA256 derives a separate vault key from the existing
installation auth key. Keep the existing private .env and SQL backup
protected; possession of both can permit decryption. Rotation of the
installation auth key requires authorized provider reconnection. SQL app
principal may select and update only mutable connection columns on the
three seeded slots; no insert/delete/platform mutation or publication grants.
Connection mutations recheck authorization and version before committing,
audit safe status metadata, and return no secrets. TLS fetch permits only
fixed official HTTPS host/path combinations using Bearer authentication,
rejects redirects, sanitizes errors, limits response size and time.

## API (administrator-only)

All writes require the existing Origin, Bearer and X-AOSMM-Request security
headers. The revision-bound manual action also requires current administrator
approval and due/unpaused/unexpired state. See OpenAPI for route definitions.

- GET /api/v1/social — five platform statuses and public metadata.
- POST /api/v1/social/{facebook|instagram|threads}/connect —
  version, expectedIdentity, accessToken.
- POST /api/v1/social/{platform}/recheck — version.
- POST /api/v1/social/{platform}/disconnect — version.
- POST /api/v1/queue/manual/{targetId} — empty JSON object; returns approved
  caption and media metadata for TikTok or X only. It does not publish.

## Manual handoff

In Publishing Queue, due and approved X/TikTok entries offer Prepare manual
post. The server independently rechecks the latest approved revision,
schedule, pause, expiry, platform, ownership/staff restrictions and media
availability. Copy the returned caption, download its approved media and
open the official website. The actual submission occurs outside AOSMM and
cannot be observed or prevented by AOSMM; recheck if the approval changes.
Nothing is marked published by preparation. Do not click publish on a
provider until the administrator has confirmed the exact post.

## Validation

The offline tests use deterministic provider responses, not actual Meta
tokens. The Windows installer rehearses the additive SQL migration in a
rolled-back transaction; applies and verifies schema/grants; tests live
authentication, queue guards and encrypted token SQL roundtrip inside a
rollback (no diagnostic credential retained). It separately checks the
PublicationJob count as Windows SQL administrator. Live provider identity
checks require your own authorized developer app and tokens after installation.
