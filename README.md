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
