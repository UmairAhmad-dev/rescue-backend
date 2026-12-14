# RESCUE-IQ shared backend

The foundation runs a single Express 5 and Socket.IO server with TypeScript ESM on Node 22. Bilal owns tracking (M2), triage (M9) and hospital (M6). These modules, authorization and the shared data model are pending. Keep the server local until authentication, resource checks and TLS are in place.

## Local setup on Windows

Use Node 22 (tested with 22.14.0) and npm. The lockfile resolves Prisma, its client and PostgreSQL adapter at 7.10.1. Local database target is PostgreSQL 19 with PostGIS 3.7.0.

From the backend directory on a fresh checkout, run the following in PowerShell. Skip installation if dependencies are already present.

~~~powershell
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
~~~

Edit .env locally. Keep credentials out of Git, logs and frontend configuration.

|Variable|Meaning|
|---|---|
|DATABASE_URL|Required PostgreSQL URL with a host and database name. Replace user and password placeholders and percent-encode special characters.|
|PORT|Optional integer from 1 through 65535. Defaults to 5000.|
|NODE_ENV|development (default), test or production.|
|CORS_ORIGINS|Optional comma-separated browser origins including scheme and port, without paths or trailing slashes. Omit to grant no cross-origin browser access.|

Restart after changing settings. The CLI reads DATABASE_URL from prisma.config.ts. The disconnected adapter factory in src/platform/db/adapter.ts is ready for the approved schema. Client generation, database queries and migrations are deferred. No database connection is required for liveness or tests.

## Run

~~~powershell
npm.cmd run dev
~~~

Check from a second terminal using the configured port.

~~~powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
~~~

Expected JSON is `{"status":"ok"}`. This checks HTTP liveness only. Socket.IO shares the HTTP port at /socket.io/ with no application events. Origins restrict browser access only. Requests without Origin can connect. Never rely on CORS for authorization.

## Verify and run compiled output

~~~powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
$env:NODE_ENV = "production"
npm.cmd start
~~~

Use Ctrl+C to stop. Set NODE_ENV back to development or open a fresh terminal before local development. npm.cmd run test:watch runs Vitest interactively. npm.cmd audit reviews dependency advisories without applying changes.

## Layout and conventions

- src/app.ts assembles middleware and routes independently of the network listener.
- src/server.ts validates environment, starts HTTP and closes Socket.IO on termination.
- src/modules/health contains the public liveness route. Add approved business modules as siblings.
- src/platform contains shared HTTP errors, database adapter and real-time infrastructure.
- tests/foundation.test.ts checks responses, browser origins, validation and sanitized errors.

JSON requests are limited to 100 KiB. Errors use an error object with code and message. Use explicit .js extensions for relative TypeScript imports compiled with NodeNext. The production build emits only src into ignored dist. Keep .env, node_modules and generated Prisma output untracked.

## Smart Triage · Module 9 Phase 1

Development simulations only. The API needs NODE_ENV=development, TRIAGE_SIMULATION=true and an independent TRIAGE_KEY of 32 random bytes encoded as hex. Preserve this key for encrypted answers. Restart the backend after credential changes. Use the existing local SIM-ST fixtures. The migration role owns the seven new tables. The runtime role requires SELECT and INSERT only on those tables.

From rescue-backend run npm run dev. Start npm run dev separately in rescue-web/apps/admin-dashboard. On the provisioned Windows workstation run the protected review/hospital/login.ps1 helper with -Account 5, sign in as SIM-USER-5 and clear the clipboard. Add a simulation and open the row. This local credential store and helper are not provisioned by cloning the repository.

All routes use the existing /api/v1 session. GET triage/questionnaire and triage/queue serve the workspace. POST dev/triage/incidents takes scenario 0, 1 or 2. Under incidents/:id, GET triage returns the latest assessment and GET triage/history returns all revisions. Send If-Match with the incident version and Idempotency-Key with a unique request token on both writes. POST assessments takes the next checkRevision (starting at 1), ruleVersion and answers keyed by question code. POST triage-decisions takes assessmentId, finalSeverity and reasonCode for changes. Use simulation-only reasons without personal details. Only a human decision updates the simulated incident priority. No dispatch or refusal occurs. Phase 2 adds a bounded loopback advisory after rule evaluation. See [ML setup, training and evaluation](ml/README.md).

The SRS R1–R12 table drives this provisional version. Explicit unknown answers are available in the UI. Missing answers are accepted by the API for review despite the complete-check wording. Earlier table entries win ties. Known P1 matches survive incomplete input. Unmatched cases use R12 for manual review. R9 retains both service choices. Version changes require a new immutable rule snapshot. Rescue 1122 approval, the SDD supervisor-only versus SRS dispatcher override policy, controlled reason codes and the SDD justification format remain open. Coordinate production intake, station assignment and incident state transitions with the dispatch and intake owners before broadening scope. Only the dispatcher sets the final priority.

Run npm test for unit and regression tests. After npm run build, node tests/triage.integration.mjs exercises a separately migrated local rehearsal database with RIQ_TEST_DB and protected RIQ_FIXTURES supplied by the local test environment. It creates simulated history. Never target the development database with this test.
