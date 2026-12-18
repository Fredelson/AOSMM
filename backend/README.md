# AOSMM — Backend Step 16

Local, read-only REST API foundation for Alpha Omega Social Media Marketing Manager. This is not a production deployment. It does not replace the existing React application or access its records.

## Run locally

Use Node.js 24 or newer and npm 10 or newer. On Windows, use the enclosing package installer, or from a **new** backend directory run:

```powershell
Copy-Item .env.example .env
npm ci --include=dev --ignore-scripts --no-audit --no-fund
npm run verify
npm run dev
```

`npm start` runs the same JavaScript server without watch mode. No transpilation or bundling is required: `npm run build` checks JavaScript syntax, parses the API document, and verifies application imports. `npm run verify` adds configuration validation, ESLint, tests and in-process HTTP diagnostics. Internet access to the npm registry is needed for dependency installation unless packages are cached.

The server listens on `127.0.0.1:4000` by default. Frontend development can continue independently on port 5173. `.env.example` contains safe defaults only; `.env` is ignored by Git. Configure an alternative local port via `AOSMM_PORT` if needed. Keep the local-only restrictions intact. Do not send credentials to these read-only routes.

## Real HTTP endpoints

| GET path | Status | Purpose |
|---|---:|---|
| `/` | 200 | Service information |
| `/api/v1/health` | 200 | Running process, version and uptime |
| `/api/v1/ready` | 503 | Deliberately unavailable: database/authentication not implemented; publishing disabled |
| `/api/v1/capabilities` | 200 | Actual feature flags and five planning platforms |
| `/api/v1/openapi.json` | 200 | Machine-readable API contract |

Example: `Invoke-RestMethod http://127.0.0.1:4000/api/v1/health`. HEAD requests to read endpoints are also supported. `503` readiness is expected. No live publishing endpoint, OAuth flow, or user registration is exposed.

## Source organization

- `src/config/`: validated environment and service metadata
- `src/http/`: local access rules, response/error envelopes, request context, HTTP lifecycle
- `src/modules/system/`: health, readiness, capabilities and API reference routes
- `src/modules/platforms/`: platform planning registry
- `src/utils/`: structured, redacted request logging
- `src/app.js`: injectable Express application factory
- `src/server.js`: entry point, startup and graceful stop
- `docs/`: API contract and compatibility notes
- `scripts/`: configuration, build verification and diagnostics
- `tests/`: automated configuration, HTTP, lifecycle and CLI tests

## Security boundary

Loopback-only networking, strict local origin/host checks, security headers, a bounded JSON parser, in-memory request limits, request IDs and sanitized errors/logs are foundation measures. They are not substitutes for authentication, authorization, database constraints or deployment hardening. No live API credentials, social data, or media are bundled. All five platforms remain disconnected, and X stays manual-only under the no-paid-API policy. Live publishing and analytics availability depend on platform permissions and current API terms; no subscription is enabled.

## Next step

Step 17: MySQL Community database and Prisma schema/migrations. Step 18: administrator authentication and future staff authorization. See `docs/frontend-compatibility.md` for preservation and migration boundaries. The backend must enforce manual, revision-aware approval before any future publishing operation; an imported local status must never serve as publish authorization.
