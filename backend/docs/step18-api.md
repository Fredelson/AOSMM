# Step 18 local API contract

Base: http://localhost:4000/api/v1. Only explicit local frontend origins are allowed. Unsafe methods need allowed Origin and X-AOSMM-Request: 1. Requests and responses are JSON unless otherwise described. Response shape: {ok:true,data,requestId} or {ok:false,error:{code,message},requestId}. No stack traces, refresh token or password hashes in responses. Bearer token required where indicated.

| Method | Path | Body / access |
| --- | --- | --- |
| POST | /auth/login | {email,password}; issues JWT plus HttpOnly refresh cookie |
| POST | /auth/refresh | Refresh cookie; rotates credential |
| POST | /auth/logout | Refresh cookie and optionally bearer; revokes session |
| GET | /auth/me | Bearer; public current user |
| GET | /auth/sessions | Bearer; own active sessions |
| DELETE | /auth/sessions/:id | Bearer; own session only |
| POST | /auth/password | Bearer; {current,next}; revokes all sessions |
| GET | /admin/users | Administrator only; up to 500 accounts |
| POST | /admin/users | Administrator only; {email,displayName,password}; STAFF only |
| PATCH | /admin/users/:id | Administrator only; {displayName?,enabled?,password?}; STAFF only |
| GET | /admin/activity | Administrator only; latest 200 audit events |
| POST | /admin/local-decisions | Administrator only; {items:[{id,title,fingerprint}],decision,notes?}; local planning receipts |
| GET | /admin/revisions | Administrator only; up to 100 current SQL revisions still undecided |
| POST | /admin/revisions/:id/decision | Administrator only; {decision,notes?}; latest SQL revision only; unpreviewable media approval refused |

Decisions: APPROVED or REJECTED; rejection requires a non-empty note. Temporary staff passwords must be changed before admin or review actions. No public registration, user deletion, administrator deletion or publishing endpoint. The runtime account cannot insert publication jobs. Browser content is local, not shared SQL data.

For a live check run Test-Step-18.ps1 from outside the project. It prompts for the actual administrator and checks SQL login permissions, login, session identity, refresh/reuse, audit and logout on an ephemeral loopback port. It does not create artificial users or content in the database.
