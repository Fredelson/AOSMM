# Frontend compatibility and data preservation

The completed Step 15 frontend snapshot was inspected as the integration reference. Step 17 updates only the sibling `backend` directory; it does not edit any React sources, call browser storage, alter the frontend origin, or seed fake records.

## Future data migration (not in Step 16)

- IndexedDB `aosmm-posts` (version 1, `posts` store) and `aosmm-media` (version 1, `media` store) hold local posts and media. Preserve original IDs and media records when designing the transfer.
- Local settings use `aosmm.settings.v1`; templates use the `aosmm.template.v1.` prefix; social-account insight cache uses `aosmm.social-account-insights.v1`. Do not treat cached account labels or metrics as live permissions or verified analytics.
- Investigate title, content type, media references, platform selection, `platformCaptions`, campaign, `expiresOn`, schedule mode/date/time, UTC `scheduledAt`, history and approval state in the latest source before mapping records. Preserve Dubai scheduling semantics (`Asia/Dubai`).
- Platform identifiers: `facebook`, `instagram`, `tiktok`, `threads`, `x`. Distinguish planning support from authorized API operations.
- Migration must be explicit, previewable, idempotent, authenticated, validated and non-destructive. Never clear browser records without a separate verified backup and explicit approval. Imported approval flags are historical metadata, not server authorization; require a real administrator approval against the current content revision before publication.
- Keep the original frontend behavior and styling. Do not make its existing modules depend on the Step 17 API yet.

## Proposed backend sequence

| Step | Scope |
|---:|---|
| 16 | Foundation, REST API, configuration, diagnostics and tests |
| 17 | SQL Server Express and Prisma schema/migrations |
| 18 | Single administrator bootstrap, login, session/refresh, future staff roles; no public signup |
| 19 | Brand and application settings |
| 20 | Media library and safe storage |
| 21 | Content/posts and templates |
| 22 | Mandatory manual approval, immutable history and revision checks |
| 23 | Schedule, execution queue and retries; approved revisions only |
| 24 | Frontend API integration and controlled local-data migration |
| 25 | Notifications |
| 26 | Local self-hosted n8n workflows |
| 27 | Social OAuth and publishing adapters, subject to platform access; safe manual fallback |
| 28 | Optional local AI caption assistance in Create Content (no standalone studio) |
| 29 | Analytics, engagement and comments where authorized; reporting/export |
| 30 | Operational audit logs, backup and recovery |
| 31 | Security and functional testing |
| 32 | End-to-end integration and acceptance |
| 33 | Deployment decision after local verification |

Sequence is a working plan; later stages may be refined after testing each module. No Google Business Profile integration, paid subscriptions, or unattended publishing without prior approval.
