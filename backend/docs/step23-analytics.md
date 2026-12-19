# Step 23 — Social analytics and reporting
Administrator-only SQL-backed append-only measurements. No automatic publishing, paid API, public registration, private messages or comment text. The existing publishing authorization and audit ledger remain unchanged.

- Facebook: confirmed page-published post counts (reactions, LIKE-specific count, comments and shares when returned) and page followers.
- Threads: confirmed published post lifetime views, likes, replies, reposts, quotes; account followers.
- Instagram: authorized account followers only (Instagram Login). Post observations are manual at this step.
- TikTok and X: manual observations only. All five platforms accept manual post counts for a recorded publication receipt, and manual follower measurements.
- Provider response fields unavailable or denied remain null. No inferred zeros; API and administrator-reported sources are never mixed. A manual receipt is not proof of external publication.
- Administrator may run the next batch manually or explicitly enable automatic read-only synchronization. Default is disabled. A batch scans at most three post targets; account identities are reverified before reads. Existing verified connection credentials are encrypted and reused; scopes, app review, platform eligibility and real provider access must be established separately.
- Reports filter by Dubai calendar dates, source and platform. Latest cumulative snapshot per destination in filter period; history is retained; totals missing any measured target stay unavailable (coverage shown). Unmeasured targets are not part of the totals. Engagement = likes + comments + shares when all known; rate divides by positive post reach. Summed post reach is not unique audience. Rank within platform only. Follower growth is latest minus earliest within source/account/filter.
- CSV neutralizes formula injection. XLSX includes five actual worksheets: latest, post history, followers, summary and notes; text is stored as text. No new dependency.
- API under /api/v1/analytics: GET report, targets, control, export; POST post, account, control, sync. All require admin JWT; writes require exact local origin and CSRF header. The SQL runtime can insert but not update/delete snapshots; audit events record changes.
- Live diagnostic uses actual SQL and existing admin; simulated receipts and observations are rolled back. The diagnostic draft is archived and audit entries retained. No real provider request is made.
