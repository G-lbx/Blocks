# Blocks Installation and Startup

## Prerequisites

- Node.js 24.11.0 or later (stable releases), and npm.
- Access to the npm registry when dependencies need to be installed.

The project records Node 24 in `.node-version` as a development default, not an
upper version limit. The startup, check and storage-test launchers accept the
minimum version declared in `package.json`, including Node 25 and newer stable
releases. They prefer the current Node runtime when it meets the minimum, then
look on PATH and in standard installation locations. A version file does not
change the active runtime by itself. The launchers do not change the computer's
default runtime.

## Start the server

From the repository directory, run:

```sh
npm run go
```

When a runtime dependency is missing or differs from the lockfile, this command installs runtime dependencies from
`package-lock.json` before starting the server. Open `http://127.0.0.1:3000` in
your browser. Keep the terminal running while using the server. Press Ctrl+C
to stop it.

For an already installed project, start only the server with:

```sh
npm start
```

`npm start` selects a supported runtime and starts the server. It never installs
dependencies or runs configuration/service checks. Missing dependencies cause
startup to fail; install them manually or run `npm run go` to prepare them.
Neither startup command requires service credentials or successful online checks.

To select a specific runtime, set `BLOCKS_NODE_PATH` to its executable:

```sh
BLOCKS_NODE_PATH=/path/to/node npm start
```

An invalid or unsupported explicit path reports an error; it does not silently
fall back to another runtime. The same override applies to `go`, `check` and
`test:storage`.

To select a different port:

```sh
CD80_PORT=3001 npm run go
```

`CD80_PORT` is the primary port variable, matching `.env.example`. `BLOCKS_PORT`
remains supported for compatibility when `CD80_PORT` is unset. If both are set,
`CD80_PORT` wins. If neither is set, the server uses port 3000.

The selected value must be an integer from 0 to 65535; port 0 requests an
available port from the operating system. An empty or invalid `CD80_PORT`
reports an error instead of falling back to `BLOCKS_PORT`. Set variables in the
terminal environment; `.env.example` is a reference and is not loaded by the
startup launcher.

## Verify startup

The home page confirms that the server is running. `GET /health` returns the
server status and Node version. Unavailable endpoints return a JSON error.

## Development checks

With Node.js 24.11.0 or later active, install dependencies after pulling team
updates and run the required pre-commit checks:

```sh
npm install
npm run verify
npm run test:storage
```

`npm run verify` runs source/frontend type checking, the team's tests, and the
startup acceptance check in order, stopping if a command fails. Storage
acceptance remains a separate command. These checks do not install dependencies
or contact external services. Stop and inspect any failure before continuing.

`npm run test:startup` can also run independently. It checks runtime selection,
version boundaries, startup/shutdown, the home page and `/health`, and that
`start` never invokes installation. Missing-dependency cases use temporary
copies and a fake installer; they never download packages or alter the working
installation. A failure retains the temporary evidence directory.

`npm run typecheck` checks the team's source configuration and the frontend
configuration in `scripts/tsconfig.web.json`. Keep the existing dependencies and
scripts when adding packages. React, React DOM and ECharts are development
dependencies; production browser assets must be built and committed before the
complete frontend can be delivered with `npm ci --omit=dev`. The current status
page uses static CSS and does not require a browser build.

## Configuration and service verification

Set `TUSHARE_TOKEN` and `GITEE_AI_API_KEY` in the terminal environment without
writing their values to source files or shell history. Run:

```sh
npm run check
```

The command selects a supported Node runtime, checks every declared runtime dependency and dependency-lock consistency,
validates the local server configuration, and verifies external service access.
It does not install dependencies or start a server. It can run while the server
is already running.

- Tushare: one `trade_cal` request for a single calendar day. Success verifies
  this interface only, not every dataset permission.
- GLM-5.3: one short text-completion request with a small output limit. This is
  a real service call and uses the configured service resources.
- Each configured service is requested once, with a 30-second timeout and no
  automatic retries. Missing credentials are reported without sending a request.
- Credentials, returned calendar rows, and generated text are not printed.
- All required checks passing returns exit code 0. Any required failure returns
  exit code 1 after the report is complete. A check failure does not stop the server.

In a second terminal, the exit status can be inspected immediately afterwards:

```sh
npm run check
echo $?
```

Application integration is still pending; this command does not establish that
application features have been implemented.

## Current functionality

This version provides the Express startup entry point, a local status page, and
the configuration and external-service check. The status page loads the shared
theme from `/assets/theme.css` and uses its variables through `/assets/platform.css`.
Application creation, data access and execution are not integrated.

## Shared interfaces during integration

`src/platform/index.ts` exports `StoredApp`, `RunRecord` and the eight storage
functions from `docs/CONTRACTS.md` section 4. It uses the real `AppDocument`
schema and `appVersion` from `src/app-schema/index.ts`. Unknown document keys
are rejected. Optional data `window` and `filters` are preserved; this module
does not resolve parameter names or fetch data.

The storage adapter uses Node's built-in SQLite and has `STUB = false`.
Applications, run records and state are saved on disk and survive a process
restart. No additional database package or server is required.

The default file is `data/blocks.sqlite`, relative to the repository root,
regardless of the caller's working directory. To use a different file:

```sh
BLOCKS_DB_PATH=/path/to/blocks.sqlite npm run go
```

Relative overrides also resolve from the repository root. Empty paths, paths
containing a null character, and `:memory:` are rejected. Configure the path
before the first storage operation; changing it requires restarting the process.
The database directory and first database are created on first storage use.
Existing files are opened without clearing their contents. Unsupported versions
and files belonging to another database are rejected. Runtime database files
and journal files are ignored by Git.

Stored values must be JSON-compatible: null, booleans, strings, finite numbers,
dense arrays and plain objects with enumerable string-keyed data properties.
Explicit `undefined`, Date, BigInt, Map, Set, non-finite numbers, functions,
symbols, accessors, sparse arrays and cycles are rejected with English errors
before writing. Omit optional properties instead of setting them to `undefined`.
Values are never silently converted or discarded.

Database opening, permissions, corruption or version errors fail storage
operations. A busy database fails immediately without waiting or retrying.
Storage never falls back to memory or recreates an existing database. The core
home page and `/health` remain available because storage opens only on first use.
The configuration/service check does not establish database availability.

- `saveApp` creates a new application ID on each call.
- Lists are separated by local profile. Run history is newest-first; an omitted
  limit returns all records. Equal run timestamps preserve first-insertion order.
- Saving an existing run ID replaces its record without changing insertion order.
- Deleting an application also removes its runs and state in the same database
  operation through foreign-key constraints.
- `getApp` returns `null` for a missing application. Missing state returns `{}`.
- `setState` replaces the previous state and requires the application's owning
  profile. Saving a run requires an existing application.
- Returned values are copies; modifying them does not change stored records.

### Storage acceptance check

From the repository directory, with the existing dependencies installed, run:

```sh
npm run test:storage
```

The launcher selects a supported Node runtime without installing dependencies. The check uses
explicitly invented data and temporary database files, never the configured
working database. It verifies independent-process persistence, restarts the
actual server, checks all eight interfaces and exercises rejected values and
database failures. It stops at the first failure and retains the temporary
directory for inspection; it cleans up after success. Type checking and the
team's existing schema tests are separate checks.

Storage persistence does not implement application HTTP endpoints, My Apps,
execution or scheduling. Those integration tasks remain pending.

`src/api/routes-apps.ts` exports the placeholder `appRoutes` array. Its `STUB`
flag is true and it provides no HTTP application endpoints yet. The shared route
entry format and ownership of `src/api/index.ts` still require team agreement.

`web/src/app-types.ts` re-exports the real document and element types for the
frontend. The shared `web/src/theme.css` provides every agreed visual variable
for `daylight`, `night`, `paper` and `desk`. The initial theme is `daylight`;
price colors default to the required `cn` convention. Set `data-theme` and
`data-convention` independently on the document root. Interface and chart code
must use these variables instead of defining their own colors or pixel sizes.
