# AOSMM frontend — Step 18

React + Vite + Material UI, original navy/gold theme. Start backend first, then run npm run dev from frontend. Use http://localhost:5173 (or the configured 127.0.0.1 origin). Both frontend and backend must use the same loopback hostname for the refresh cookie.

The installer provisions the first administrator locally. Login is now required; no public registration. The profile menu shows the signed-in user, My Sessions and Sign out. Administrators have User Management, Audit Activity, Settings, Publishing Queue and Approval Center. Staff can create local content, upload media, schedule and submit for review; administration and approval decisions require the server role.

Browser IndexedDB/localStorage names and existing records are retained. They are local planning data, shared in one browser profile; staff account isolation of content and server-side media are future work. Existing locally approved records are historical planning statuses, not authority to publish. New local review decisions require the backend and attach a SQL audit receipt. Real SQL revisions are reviewed separately. No actual social publishing is connected.

npm run lint — ESLint
npm run build — production build
npm run test:integration — disposable Chromium/Chrome/Edge browser regression; test-only auth response interception is confined to the test runner. Set AOSMM_TEST_BROWSER to the browser executable if discovery fails. Actual authentication is tested by backend and local SQL/HTTP tests.

## Step 19
Posts and media now use the protected SQL workspace API; the existing navy/gold UI, dashboards, planning and approval workflows remain. After sign-in, choose **Import Browser Data** as administrator to copy old IndexedDB records (on the original localhost address/browser profile). All imported posts require fresh approval; originals remain intact. Settings and templates are still browser-local.

## Step 20
Publishing Queue reads the server-owned durable planning records and shared administrator pause status, not the old local preference. The existing navy-and-gold interface is retained. Page labels distinguish due, waiting, paused, expired, invalidated and manual X targets; none imply actual external publishing. Dashboard and workspace records continue using Step 19 APIs.

## Step 21: Social Accounts
The administrator's Settings > Social Accounts page displays verified
Facebook, Instagram and Threads identity metadata and protected connect,
recheck, disconnect controls. Public planning handles are kept separately.
The Publishing Queue offers due approved X/TikTok targets a manual handoff
with caption/media, never automatic publication or a fake published status.
See backend/docs/step21-social.md for account setup and limitations.

## Step 22: publication execution
Review exact destination identities, caption, media and schedule in Approval
Center. Confirm once to authorize eligible connected Facebook/Threads content.
Publishing Queue monitors execution, supports pause/cancellation and manual
handoff, and allows explicit review of older unarmed or blocked targets. An
uncertain or interrupted request is never automatically replayed. Dashboard,
Calendar, Manage Posts and reports use receipt-backed publication status while
the original approval status remains unchanged.

## Step 23
Analytics → Social media insights now reads SQL-backed, source-separated measurements. Administrators can record counts, filter and export reports, and opt in to read-only synchronization. Missing data remains N/A.

## Step 24
Administrator-only Workflow Automation manages local n8n notification delivery, encrypted shared key, trigger switches, delivery history and explicit reviewed retry.

## Steps 25–27
Settings → AI Assistant manages the optional local Ollama server control. Create Content → AI Assistant supports actual local AI drafts and explicit offline English templates. The administrator must enable a locally installed model; manual editing and mandatory publishing approval remain unchanged. Calendar, analytics and automation pages load lazily.

## Navigation organization
The main menu contains ten marketing and settings entries. Automation, User Management and Security & Audit are integrated into the administrator-only Settings tabs. My Sessions is available in the profile menu for all signed-in users. The historical browser migration screen is removed from visible navigation and search; the guarded legacy URL remains available if recovery of old local records is ever needed. No changes to SQL, stored content, or audit retention are made.
