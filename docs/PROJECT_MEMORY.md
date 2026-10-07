# Vehicle Desk — Project Memory

## Modular refactor — 2026-09-28

Started a safe staged refactor. Runtime configuration, database infrastructure, signed-session security, and vehicle domain validation/expiry normalization now live under `src/` and are imported by `server.js`. The large route implementation remains in `server.js` until route/controller/repository/worker extraction is completed and verified.

Request timeout/body-limit handling, authentication guarding, error response formatting, and liveness/readiness route handling are now also extracted under `src/middleware` and `src/routes` and wired into the server.

Vehicle-cache persistence is now extracted to `src/repositories/vehicle.repository.js` and used by records, dashboard, and deletion paths; usage and admin repositories remain to be extracted.

Usage key-detail reads are now extracted to `src/repositories/usage.repository.js`; admin and route/controller extraction remains incomplete.

Saved Vehicles listing and deletion are now handled by `src/controllers/vehicle.controller.js`; the remaining business endpoints still require controller extraction.

Session status and logout are now handled by `src/controllers/auth.controller.js`; login and other business routes remain in the legacy handler pending migration.

Login now dispatches to `src/controllers/auth.controller.js`; the old inline login block has been removed.

Audit listing and event creation now dispatch through `src/controllers/audit.controller.js`; external lookup remains.

Admin creation and listing now dispatch through `src/controllers/admin.controller.js`; admin update/deactivation and other business routes remain in the legacy handler.

Admin update and deactivation now also dispatch through `src/controllers/admin.controller.js`; the admin CRUD group is migrated.

API-plan and top-up-package CRUD now dispatch through `src/controllers/plan.controller.js`; profile/settings, API-key, usage, and external lookup routes remain.

Profile retrieval/update and password changes now dispatch through `src/controllers/profile.controller.js`; settings and other business routes remain.

Protected settings and public branding endpoints now dispatch through `src/controllers/settings.controller.js`; API-key, usage, audit, and external lookup routes remain.

External API-key creation/listing, deactivation, regeneration, and plan assignment now dispatch through `src/controllers/api-key.controller.js`; key update, usage, audit, and external lookup routes remain.

External API-key updates now also dispatch through `src/controllers/api-key.controller.js`; the key lifecycle group is migrated.

Usage summary and daily-count endpoints now dispatch through `src/controllers/usage.controller.js`; audit and external lookup routes remain.

## Scalability hardening — 2026-09-28

Added bounded request bodies and timeouts, liveness/readiness endpoints, short-lived caching for static JS/CSS, shutdown-aware responses, graceful shutdown of the HTTP server, BullMQ/Redis resources, and MySQL pool, Redis-backed external API rate windows with a local fallback, and signed stateless admin session cookies using `SESSION_SECRET`. The complete architecture and scaling boundary are documented in `ARCHITECTURE.md`. JavaScript syntax, diff checks, and the available test command passed; live checks returned 200 for liveness, readiness, and the root page, and SIGINT shutdown was observed. Redis was configured but unavailable locally, so BullMQ and Redis-rate-window behavior remain unverified. Production must use the same strong `SESSION_SECRET` across all web instances; rotating it invalidates all sessions.

Redis startup now attempts one connection and falls back cleanly when the configured service is unreachable; repeated local Redis connection errors are avoided. This fallback is not suitable for multiple production instances.

Latest verification passed syntax, diff, and available automated tests; live liveness/readiness returned 200 and graceful shutdown completed. Redis and authenticated test credentials were unavailable locally, so distributed and authenticated paths remain unverified.

## Production deployment — 2026-09-23

CyberPanel Git is attached to `rcvd.xims.au` from the GitHub `main` branch. The MySQL dump was imported into `xims_rcvd`; the server verified the application tables, 5 `vehicle_cache` records, and 2 `admins` records. PM2 process `abhigyaai` is online and serves port 4173. The production `.env` is kept only on the server. A real `WAY2API_API_KEY` still needs to be entered before live provider calls can run.

The public domain initially returned LiteSpeed 404 for `/api/profile` and `/api/plans` because only static files were configured. The vhost was updated with a LiteSpeed proxy processor and `/api/` context to forward requests to Node port 4173. Public API checks now return Node's JSON `401 Authentication required` response when unauthenticated, confirming routing is fixed.

No `.htaccess` is needed for this configuration; the vhost-level proxy is the working route. A standalone rewrite rule without a defined LiteSpeed external app produced 500 and was removed.

Clean login routing is handled by a server-side `login` alias to `login.html` because the current LiteSpeed static setup did not apply `.htaccess` rewrites. The public login URL now returns HTTP 200 with its `returnTo` query preserved.

Imported admin hashes were created with an empty pepper; production login failed while a new pepper was configured. The production pepper was aligned with the imported database and PM2 restarted. Admin password should be changed after successful login.

Clean client routes were missing static aliases on production. Aliases to `index.html` were added for dashboard, vehicle services, admin pages, plans, usage, audit, and settings; direct `/dashboard` and `/pucc` checks return 200.

The route aliases were then removed in favor of the scalable LiteSpeed vhost root proxy to Node port 4173. Node now receives all clean page URLs and API calls, so new routes do not require new server files. Protected pages correctly return 302 to login, while `/login` is served by Node with HTTP 200.

## Status correction — 2026-09-22

Shared layout update: shared-layout.js composes details with index.html's sidebar/topbar/footer and global styles. shared-account.js is used by both pages for account controls. key-details.css is content-scoped. Authenticated Chrome verification now confirms Test2 data and shared chrome at `/plan/2`; account dropdown opens correctly. Request history exports are real PDF/XLSX files and are exposed as inline icon actions in the section header.

Latest routing change: `/plan/:keyId` is now a separate HTML page (key-details.html, key-details.js, key-details.css). It loads `/api/usage/keys/:id` and cannot run the legacy Dashboard router. Usage links target the new route. Chrome verified old hash-link migration, refresh, sidebar navigation, and Back while signed out after restart. Signed-in content remains unverified. See PROJECT_PROFILE.md for scope and limitations.

Read PROJECT_PROFILE.md for the current requirements and unresolved work. Older browser-route notes below describe the original hash-based implementation, not the desired final routing.

The user requires updates to project Markdown and profile files after each implementation change; AGENTS.md records this workflow.

Request history export update: PDF and Excel actions now live inline in the Request history section heading. They call `/api/usage/keys/:id/export.pdf` or `/export.xlsx`, and the generated files contain the same latest 100 key-scoped rows shown in the table. PDF/XLSX generator checks passed; the last server restart cleared the browser session, so a signed-in browser click test remains pending.

The Request history table now supports client-side search and ascending/descending sorting by vehicle, endpoint, HTTP status, source, and timestamp, with a filtered count.

External request metadata now captures IP, forwarded chain, user-agent, device category, language, referer, host, and privacy-safe location status in `api_usage_logs`; key details and exports show IP/device/location. Existing rows remain blank for fields not previously stored.

Metadata implementation verified by syntax checks and a live port-4173 restart. Geographic lookup is intentionally not performed: public IP location would require a configured provider, while local/private addresses cannot yield a geographic location.

The login page now avoids showing the sign-in form to an active session: the server redirects authenticated `/login` requests, and login.js performs a no-store session check for cached documents.

Key detail routing remains unverified and repeatedly falls back to Dashboard. Multiple route wrappers and the hashchange conversion of `#key=2` to `/key=2` conflict with the detail renderer. Timer patches and server redirects have not demonstrated a complete fix. Do not attribute this to browser caching without evidence.

Plan form saving was verified in-browser after replacing the form `.id` check with `getAttribute('id')`: a hidden input named `id` shadows that property. The test changed Default's limit to 1,100 at that time; this is not a statement of its current database value.

Usage endpoint duplicate-handler removal was implemented. Normal admin searches do not create external API usage rows. External failed requests may retain null vehicle/status fields. Key detail history currently uses only the latest 100 global usage records. Monthly bills and genuine Excel/PDF exports remain unfinished.

Documentation update verification: source and project notes inspected; no runtime fix or server restart performed as part of this documentation update.

## Purpose

Saved Vehicles now places the master Select all control in the table header. Individual and bulk deletion uses a confirmation prompt that explains the action is recorded; the server audit entry remains `vehicle_deleted` with authenticated admin and timestamp.

Plan page presentation now uses pricing cards; plan creation and editing open in a modal, while Dashboard plan summaries use compact cards.

The metadata insert is isolated from the external lookup response path. If a new metadata column or value fails, the server logs the database error and still serves the vehicle result; the failed metadata row must then be repaired from the logged error.

The external cache/provider response path now treats audit writes as non-blocking too. This prevents an audit-table failure from becoming `External lookup failed`.

Audit ordering was corrected: `api_usage_logs` is finalized first; `audit_logs` is best-effort afterward. This preserves vehicle/status/source/cache fields for successful external cache responses.

External gateway behavior was corrected for charged verification failures: all Way2API response bodies are cached, not only 2xx responses. A 422 charged failure is saved with provider `way2api`, status 422, and cache hit 0; subsequent calls return the cached failure with cache hit 1 instead of charging Way2API again.

The common JSON response helper now preserves a cached charged failure's provider status code, including HTTP 422.

All RC entry points now require the four-digit final registration series before live lookup. `UP16AN0593` and Delhi's `DL3SDV7431` are valid; `UP16AN593` and `UP1A5930` are rejected before provider access. The parser checks the standard two-digit numeric RTO form first, then handles Delhi's alphanumeric zonal RTO format separately.

The validator now also requires a known Indian state/UT prefix, exactly two RTO digits, and one-to-three series letters. `UP1A5930` is rejected before authentication/quota/provider work.

BH-series registrations such as `22BH5021AA` are accepted. Diplomatic and old legacy formats remain blocked until provider-specific support is implemented.

The `/usage` Recent API hits table now supports client-side search, sorting, pagination, and result counts.

The Usage page no longer presents one large card around all content; its dashboard components are visually independent cards/sections.

Key details now requests and renders all metadata for the latest 100 requests, and the detail exports match those columns.

The Usage page Recent API hits table is wrapped in its own independent card, separate from summary cards and the activity chart.

The API key summary table is styled as a separate white card as well.

Usage stat cards were updated to match the Dashboard with colored gradients and type-specific icons; the server was restarted after the style update.
Dashboard stat and critical vehicle information cards now use their own gradient colors and type-specific icons, with existing values and layout preserved.
API Usage cards were aligned with the Dashboard surface system so KPI, activity, key-summary, and Recent API hits sections do not appear as nested or uneven cards.
The final Usage cascade removes the outer `records-page` card and applies Dashboard-like page spacing so each Usage section reads as its own clean surface.
API Usage table rows now visually separate like Dashboard records using spaced rows, bordered cells, rounded row edges, and hover highlighting.
Recent API hits was tightened into one cohesive card with aligned toolbar, responsive fixed column proportions, compact rows, and horizontal overflow only on narrow screens.
The Recent API hits visual pattern now matches Dashboard Recent Records, including heading margins, subtitle padding, light header styling, and flat row separators.
Corrected the Site-key Request history column mismatch and synchronized the Usage table headings with its rendered metadata cells.
Replaced the unguarded Usage table MutationObserver with a bounded, guarded synchronization so the page does not enter a DOM rewrite loop.
Removed the shared cache-notice paragraph that created unwanted text above the Usage cards.
The duplicate inner Usage heading is hidden; the main page title remains visible.
Added `topup_credits` and `api_topup_ledger`; external requests consume monthly allowance first and then one top-up credit per call. Key details expose the balance and admin-confirmed credit form. Payment processing remains intentionally unconnected until a provider is selected.
Added fixed top-up package CRUD APIs/UI, package dropdown selection on key details, and bill-history rendering from the top-up ledger. Prices are server-controlled; payment gateway integration is still pending.
Header now includes a compact search/suggestion experience, current API-call summary pill, and profile name/Manager presentation inspired by the supplied NexLink reference.
Added profile image upload/storage with circular avatar rendering and initials fallback; standalone header logout was removed in favor of dropdown logout.
Changed the header account control to a transparent circular-avatar profile block showing name, role, and email like the supplied reference.
The header profile block now hides email and shows only name plus role; dropdown summary retains name and email.
The account control includes an explicit chevron dropdown symbol.
The left sidebar-collapse icon next to the search was hidden per the reference header design.
Header controls are arranged in three responsive columns with the search filling its column and API summary centered.
Profile control order is text, dropdown chevron, then circular avatar on the right, matching the supplied visual pattern.
Header width is no longer capped by the old max-width, and desktop controls use equal one-third columns with the role chevron on the left.
Fixed horizontal scrolling by constraining the header shell to viewport width minus the fixed sidebar while keeping its inner grid full width.
Live measurement confirmed header left/right boundaries; added `overflow-x:hidden` at the document level so only intentionally scrollable tables can overflow locally.
Added `/api/usage/today` and switched the header pill to the actual current-day request count.
Fixed Usage Recent API hits initial render so pagination/search metadata columns are applied immediately; toolbar layout is forced below the card heading.

Usage Recent API hits now renders page-size choices and numbered pagination in addition to Previous/Next.

Added delayed reconciliation after initial API data load to preserve the paginated body and enforce separate heading, toolbar, and table blocks.

Prevented the legacy usage column synchronizer from overwriting the paginated Recent API hits renderer. The extra audit columns are intentional; Details is the key navigation action.

Usage pagination now guards against NaN page-size and page values, preventing valid results from being sliced away.

Usage API now returns all request metadata fields needed by the Recent API hits table instead of only the legacy six fields.

Recent API hits now uses fixed proportional columns with wrapped long metadata values to avoid clipped/misaligned columns.

External RC responses expose normalized expiry labels for PUCC, insurance, and registration/fitness dates, making direct printing straightforward.

API Documentation includes the new expiry_status response contract and example.

Official product name: AbhigyaAI Vehicle Intelligence; parent company: Xpansion Technologies.

Vehicle Desk is a local RC/vehicle information dashboard for searching Indian vehicle registration numbers, storing provider responses in MySQL, and serving repeat lookups from a local cache.

## Runtime

- Workspace: `C:\Users\admin\OneDrive\Documents\ChatGPT\RCLorryinfo`
- Local URL: `http://127.0.0.1:4173/`
- Start command: `node server.js`
- Main files:
  - `server.js` — HTTP server, provider calls, authentication, MySQL cache, API routes
  - `app.js` — browser routing, lookup UI, dashboard, tables, filters, authentication flow
  - `index.html` — page markup and current UI overrides
  - `styles.css` — base styles
  - `.env` — local credentials; never expose or print values
  - `env.example` — safe placeholder template only

## Environment variables

Provider and database values are read from `.env`.

Admin accounts are stored in the MySQL `admins` table. Admin credentials are not stored in `.env`. The table stores name, unique email, phone, password hash, role, active state, and creation time. `PASSWORD_PEPPER` is optional and may be kept in `.env` as a server-side password-hardening secret.

Do not commit `.env`, API keys, database passwords, password peppers, or passwords.

## Authentication

- Shared server guard redirects unauthenticated HTML/page requests to `/login?returnTo=...` before rendering the application shell.
- login.html/login.js are the common standalone sign-in screen, with a validated local return URL.
- session.js handles expired sessions for both app.js pages and key-details.js pages. There are no inline per-page login forms.
- Verified login redirect and successful return to authenticated Test2 details in Chrome on 2026-09-22.

- Login endpoint: `POST /api/auth/login` using email and password
- First-admin setup endpoint: `POST /api/auth/setup` with name, email, phone, and password; works only when the admins table is empty
- Add-admin endpoint: `POST /api/admins`; requires an authenticated session
- Session endpoint: `GET /api/auth/me`
- Logout endpoint: `POST /api/auth/logout`
- Sessions use an HttpOnly, SameSite=Strict cookie and expire after 8 hours.
- All `/api/*` routes require an authenticated session.
- Current access level is `admin`; the session response already includes an access field for future role-based permissions.
- Admin CRUD is available from the Admin Users page with popup add/edit forms, activate/deactivate actions, and inline validation.

## Provider behavior

- Way2API is the default provider.
- Provider selection is intentionally not exposed in the UI.
- LorryInfo support remains in the server for existing cached records and compatibility.
- Never display provider API keys or full credentials in the browser.

## MySQL cache behavior

Table: `vehicle_cache`

- Primary key: `(vehicle, provider)`
- Stores the complete provider response as JSON.
- Cache TTL: 30 days.
- Manual live refresh cooldown: 7 days per vehicle.
- Normal lookup searches the newest cached record by vehicle, regardless of provider, before making a live request.
- This prevents duplicate paid calls when the same registration was previously saved by another provider.

## API routes

- `POST /api/rc-lookup` — cache-first vehicle lookup; supports explicit refresh
- `GET /api/dashboard` — dashboard totals, critical dates, and up to 50 recent records
- `GET /api/records` — all unique saved vehicle records for the Saved Vehicles page
- `POST /api/auth/login` — sign in
- `GET /api/auth/me` — session check
- `POST /api/auth/logout` — sign out
- `GET /api/admins`, `POST /api/admins`, `PATCH /api/admins/:id`, `DELETE /api/admins/:id` — admin management
- `GET/PATCH /api/profile` and `POST /api/profile/password` — profile and password management
- `GET /api/audit` and `POST /api/audit/event` — activity audit trail
- `GET/PUT /api/settings` — business and branding settings
- `GET /api/v1/external/rc/:registration` (legacy `/api/external/rc/:registration` also accepted) — protected external cache-first RC lookup
- `POST/GET/PATCH/DELETE /api/external-keys` — create, list, update, and deactivate external API keys

## Browser routes

- `#dashboard` — dashboard cards, critical dates, recent-records card
- `#search` — registration lookup and detailed response view
- `#records` — Saved Vehicles table with search, pagination, and View action
- `#pucc` — PUCC Monitoring with search/status/date filters
- `#insurance` — Insurance Expiry with search/status/date filters
- `#fitness` — Fitness & Tax with search/status/date filters
- `#activity` — API Activity history
- `#admins` — Admin Users management
- `#audit` — searchable/sortable Audit Log
- `#settings` — business and branding settings

## UI conventions

- Zero remaining calls show Quota exhausted and an Upgrade / Update Plan action. Plan assignment retains monthly usage and does not activate inactive or expired keys.

- Site key details show Site / Postal Address from external_api_keys.application_address, not application_url.

- Light admin-style layout with a fixed dark sidebar.
- Sidebar width is compact (220px desktop, 190px at smaller widths).
- Header contains saved-record search and Logout; no duplicate header navigation menu.
- Footer begins after the sidebar and uses the full content width.
- Visible labels use consistent title-style capitalization.
- Search and record detail UI share the same normalized field renderer.
- Data tables support searching and sortable column headers; action buttons use icons with tooltips.
- Saved Vehicle details open in a popup instead of redirecting to Search.
- Footer uses a full-height layout and stays at the bottom on short pages.

## Vehicle response normalization

Common fields are mapped from both provider formats, including:

- Registration number
- Owner and addresses
- Manufacturer/model
- Fuel, body type, category
- Chassis and engine
- Insurance and tax dates
- Fitness date
- PUCC number and PUCC expiry date
- Status and technical specifications

Provider-specific response JSON is still retained in MySQL for audit/raw-response access.

## Safe development notes

- Use `apply_patch` for source edits.
- Do not print `.env` contents.
- Keep `env.example` limited to placeholders; never copy real credentials into it.
- External API integration details are documented in `EXTERNAL_API.md`; external keys are stored as SHA-256 hashes and shown only once at creation. Keys support per-minute rate limits, daily quotas, expiry dates, and optional IP allowlists. External calls are audited and use MySQL cache before Way2API.
- After server changes, restart the Node process on port 4173.
- Verify the browser UI after layout changes.
- Preserve the cache-first behavior unless a user explicitly requests a live refresh.
- API documentation endpoint examples are origin-aware: production displays `https://rcvd.xims.au/api/v1/external/rc/...`, while local development displays the localhost endpoint.
- Admin edit saves a supplied password by hashing it with the configured pepper; leaving the edit password blank preserves the current password. Password values are never written to audit logs.
- Saved Vehicles supports individual and bulk deletion with confirmation. Deletion uses the authenticated `DELETE /api/records/:vehicle` route, removes all provider-cache rows for that registration, and writes `vehicle_deleted` to the audit log.
- Saved Vehicles keeps the select-all checkbox in a fixed centered first table column, separate from the Registration column, preventing header overlap.
Plan/top-up executable coverage now verifies selected-key plan assignment and top-up balance/ledger persistence after reload. Invalid plan IDs are rejected. Key-detail responses now include the assigned `plan_id`.

## Latest local usage-log correction — 2026-09-24

Added `test/TEST_CASES.md`, `test/README.md`, and executable `test/api.test.js` on 2026-09-25. The latest `npm test` run passed 3 tests, skipped 4 authenticated cases because test credentials were not configured, and had 0 failures. Port 4173 was verified listening; no browser verification was performed.

The test suite now reports a rejected test-admin login as the root cause and skips dependent CRUD cases instead of producing cascading 401 failures.

Authenticated test verification completed on 2026-09-25: `npm test` returned 7 passed, 0 skipped, and 0 failed while port 4173 was listening.

Admin CRUD test coverage was expanded to verify invalid-email rejection, name/email/phone/role edits, password update, login with the updated password, and deactivation. The expanded test requires a fresh `npm test` run.

Executable API coverage was expanded for profile/settings validation, audit-event creation, API-key lifecycle, usage/dashboard/records/today endpoints, plan/top-up actions, and external registration validation. On 2026-10-01, `npm test` completed with 3 passed, 8 skipped, and 0 failed; the skips are environment-dependent (port 4173 and test credentials). Browser-only interactions still require browser automation or manual QA.

The 2026-10-01 architecture audit found that the modular `src/` foundation is working but the conversion is not complete. `server.js` still contains duplicate legacy implementations, most importantly external RC lookup and remaining dashboard/auth/business routes. The next implementation step is to extract those handlers and delete the old blocks. Formal versioned migrations, live Redis/multi-instance verification, authenticated integration tests, metrics/alerts, and load testing are also still missing.

The external RC lookup logic was extracted into `src/controllers/external-lookup.controller.js` and placed ahead of the old inline handlers. This changes the active dispatch boundary, but the duplicate old handlers remain in the file and must be removed before the refactor can be called complete. Live provider and Redis behavior remains unverified.

The active request dispatch now routes authentication, admin, plans, profile, settings, API keys, usage, and audit endpoints through the modular controllers before the legacy implementations. Remaining extraction work is the usage-detail/dashboard/records path and deletion of the now-unreachable duplicate blocks.

Dashboard, records listing, and record deletion were added to the active modular vehicle dispatch. `vehicle.repository.js` now supplies dashboard totals; the old dashboard/records code remains below as unreachable cleanup debt.

Usage key detail and PDF/XLSX export now dispatch through `usage-detail.controller.js`, using the usage repository and existing export module. Setup, top-up credit, and external usage summary remain to be extracted before the legacy route blocks can be deleted.

Setup, top-up credit, external usage summary, and internal `/api/rc-lookup` are now routed through modular controllers. Duplicate business route implementations were removed from `server.js`; the remaining verification work is full runtime and authenticated testing, plus the separate migration/operations improvements.

Final conversion verification: a live server test run completed with 3 passed, 5 skipped, and 0 failed. Live route checks returned liveness 200, expected readiness 503 without database availability, and 401 for protected dashboard/profile/external-usage/internal-lookup requests. The server remained alive and shut down gracefully.

The final prerequisite audit found no process-level database, Redis, session-secret, or test-admin credentials, and the Docker daemon is unavailable. This is why the authenticated and Redis/provider integration cases remain skipped; they were not falsely reported as passing.

Redis testing documentation was added in `REDIS_LOCAL_TESTING.md`, including Docker Desktop commands, port verification, `.env` settings, startup confirmation, and the distinction between Redis availability and MySQL readiness.

Redis was subsequently enabled locally in Docker (`rc-lorryinfo-redis`, `redis:7-alpine`); TCP 6379 and `redis-cli ping` (`PONG`) were verified. A project startup with `REDIS_URL` logged the BullMQ worker as enabled. The supplied admin credentials were tested without persistence and returned HTTP 401, so the five authenticated suites remain skipped until that account is present and active in the configured MySQL database.

Added a Git-ignored `.env.test` with the supplied local test settings and automatic loading in `test/api.test.js`. This removes the need to export credentials in every shell, but it does not create the admin account; the configured database must contain an active matching account before authenticated tests can run.

Added Redis distributed single-flight protection for external RC queue misses. The lock owner creates one BullMQ job; concurrent callers wait for the MySQL cache or receive a bounded queued response. A Redis-enabled three-request test for `HR05BM5363` confirmed all three responses came from `_cache.source: mysql`; no paid live-call assertion was made because the registration was already cached.

Five concurrent `HR02AH0041` requests were tested. One first-run request exposed an incorrect BullMQ v6 completion API call; it was fixed to use `job.waitUntilFinished(queueEvents, timeout)`. The follow-up run returned four cache-hit 200 responses and one quota-protecting 429. See `RC_CONCURRENT_USER_GUIDE.md` for the reusable five-user test procedure.

For fresh `UK17W2900`, five concurrent requests returned the same successful provider order ID and one cache row. The usage rows initially misclassified four joined responses as `way2api`; `external-lookup.controller.js` now records joined cache results as `mysql`/`cache_hit=1`. Historical usage rows remain unchanged for audit integrity.

Fixed a process-crashing dispatch bug in `src/routes/system.routes.js`: handled health requests now return `true` to prevent the legacy handler from writing a second response. Live checks confirmed liveness 200, expected readiness 503 without database availability, and external registration validation 400 while the server stayed alive.

External gateway usage rows now receive the vehicle registration, source (`mysql` or `way2api`), HTTP status, and cache-hit flag after the lookup completes. Existing rows created before this correction may still have NULL vehicle/source/status fields and cannot be reliably reconstructed.

Verification: `node --check server.js` and `node --check app.js` passed; the verified local Node process was restarted for port 4173. Browser end-to-end Postman-to-dashboard verification remains pending.
- Top-up package edit now uses a guarded capture-phase form handler, sends the package ID plus all editable fields, reports failures, and reloads the Plan Management list after a successful update. The CRUD test now verifies the full PATCH payload, not just package creation.
- Plan Management now shows deactivation controls for plans and top-up packages. Existing top-up packages are checked by ID before update so unchanged edits no longer appear as missing records.
- After the top-up/plan action correction, the local Node server was restarted and verified listening on port 4173 with HTTP 200 from the homepage.
- The top-up edit modal explicitly sets the hidden package ID before submission so edits call `PATCH /api/topup-packages/:id` rather than accidentally creating a new package or targeting an empty ID.
- Top-up package saves no longer force a page reload; the package list is refreshed in place and duplicate-name/API errors remain visible in the modal.
- Chrome reproduced the top-up bug as a native GET form submission. The Save control is now explicitly non-submit and the guarded API handler was verified by creating and editing a package in the browser; the updated row rendered correctly without a page reload.
- Top-up CRUD tests now cover all form fields on create/edit and verify deactivation plus persisted inactive status; the manual test case documents invalid-field and duplicate-name checks.
- Full local checks on 2026-09-25: all JavaScript syntax checks and diff checks passed; npm test had 3 passed, 5 skipped, 0 failed; unauthenticated/auth contract and external validation passed; authenticated CRUD tests remain skipped without test credentials; main local page routes returned HTTP 200.
# User guide page — 2026-10-01

Added the authenticated shared-shell `/user-guide` route and Vehicle Services menu entry. The page explains application search, MySQL cache-first behavior, Redis/BullMQ single-flight concurrency, API Usage source interpretation, API keys, quotas/top-ups, errors, and local testing. `node --check app.js`, `node --check server.js`, and `git diff --check` passed. Browser navigation and authenticated visual verification remain pending; no server restart was performed for this documentation/UI-only update.

# Way2API RC Lite endpoint — 2026-10-06

Way2API internal and queued RC requests now use `POST /api/v1/rc/lite` with the existing Bearer authentication and `rc_number` body. Response normalization, charge-aware retries, and cache behavior remain unchanged. Syntax, diff, and live server checks were performed after the update.
The shared top bar now shows the configured default provider next to the current-day API-call count. Static client update; no server restart is required. Browser verification should confirm the label after authenticated dashboard refresh.
