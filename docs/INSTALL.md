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

The home page opens My Apps. `GET /health` returns the server status and Node
version. Unavailable endpoints return a JSON error.

## My Apps

Open `http://127.0.0.1:3000/apps` (or the configured port).

1. Choose **Import app**, then select a JSON application file or paste its content.
   The file must be no larger than 1 MiB. This imports an application definition,
   not a CSV or Excel dataset.
2. Blocks checks the document with the shared application validator. Invalid
   documents show an explanation and are not saved. Validation warnings do not
   prevent import and are shown separately. No application executes during import.
3. After import, the app appears in My Apps. Open its card to see the saved app's
   name, description and details. Use **Back to My Apps** to return to the list.
   Direct links and page refreshes work for the same local library.

Applications persist in SQLite across server restarts. A persistent, HttpOnly,
SameSite=Strict cookie named `blocks_profile` selects this browser's local
library. Keep cookies enabled. A different browser profile has a separate
library; clearing the cookie disconnects the browser from its previous library
without deleting its saved records. These local profiles are not account login
or organisation authentication. Use the same hostname when returning to a library.

Opening an app currently shows its saved details. Data binding, execution,
result screens for saved apps, export and scheduling are not integrated yet. Import success
confirms document validation and saving; it does not mean the app can run.
If storage is unavailable, My Apps reports the failure instead of displaying
an empty library. The home page and `/health` remain available.

## Development checks

With Node.js 24.11.0 or later active, install dependencies after pulling team
updates and run the required pre-commit checks:

```sh
npm install
npm run verify
npm run test:storage
```

`npm run verify` runs source/frontend type checking, a browser-asset freshness
check, the team's tests, startup acceptance and My Apps acceptance in order,
stopping if a command fails. Storage
acceptance remains a separate command. These checks do not install dependencies
or contact external services. Stop and inspect any failure before continuing.

`npm run test:startup` can also run independently. It checks runtime selection,
version boundaries, startup/shutdown, the home page and `/health`, and that
`start` never invokes installation. Missing-dependency cases use temporary
copies and a fake installer; they never download packages or alter the working
installation. A failure retains the temporary evidence directory.

`npm run typecheck` checks the team's source configuration and the frontend
configuration in `scripts/tsconfig.web.json`. Keep the existing dependencies and
scripts when adding packages. After changing a browser entry or its renderer, run
`npm run build:web` with development dependencies already installed, and commit
all generated files in `web/assets/` alongside the source. `npm run check:web`
checks the four application modules (`app`, `screen-elements`, `screen-example`,
`charts`), the ECharts browser distribution and its license and notice files.
The build uses native browser modules and the existing TypeScript compiler,
rewriting local `.ts` imports to `.js`. It copies the already-installed, declared
ECharts version; it installs and downloads nothing. It does not replace type
checking. Startup serves the committed assets without development dependencies,
building or fetching browser packages. ECharts loads lazily from the same server
when a chart is mounted; no CDN is used. React integration remains separate.

`npm run test:apps` checks the My Apps endpoints using invented documents and
temporary databases: import validation, profile separation, upload limits,
static pages, process restart persistence and storage failures. It installs
nothing, makes no external service requests, stops at the first failure and
retains failed evidence for inspection. The browser acceptance flow is import,
open, return to the list, refresh and open again.

## Screen elements — user-reported manual acceptance

The source for Preparing task 4 is present: `Table`, `Metric`, `Text`, `Callout`
and `List`, with `Section` for layout. Browser assets are present, and the user
reported successful manual acceptance of task 4. No itemized browser record or
full automated verification result accompanies that report. My Apps acceptance
alone does not cover this page, and this report does not cover the later charts.

After building the browser assets and restarting the server, `/screen-elements`
is the dedicated example page. Its `/api/screen-example` endpoint validates one
fixed, explicitly invented application and runs it through the existing engine
using eight invented rows. It accepts no application or data input, contacts no
external services and saves nothing to SQLite. `/gate1` remains available.
This example is not an execution endpoint for applications in My Apps.

`web/src/screen-elements.ts` exports `renderScreen(ui, results)`, which returns a
DOM element. It receives the validated document's `ui` and a Map of named engine
results, each with `columns` and field-keyed `rows`. The fixed example serializes
the engine's Map as entries for transport; the browser restores that Map.
Always request the relations referenced by UI `from` fields through the run
engine's `want` option, including those not marked as key steps.

- Tables use only document-declared columns, in document order, with document
  labels and formats. An omitted optional label displays `Column 1`, `Column 2`,
  etc.; raw result field names are not used as headings. Pagination follows
  `pageSize`; the example uses five rows per page.
- A Metric expects at most one row. Missing values display an em dash, not zero;
  multiple rows or a missing result produce an explicit unavailable message.
- Percent values are already percentages: `25` displays as `25%`. Money uses
  two decimals without inventing a currency. Exact numeric strings from the
  engine remain strings to avoid loss of precision. Date strings retain their
  calendar date without conversion to the browser's time zone.
- Text and Callout content is plain text. Lists support document-defined title,
  body, grouping, link and tone fields. Only HTTP(S) links without embedded
  credentials become clickable; example links use a reserved domain.
- Layout and tones use the shared theme variables. Charts are provided by task 5
  below; input controls still show an unavailable message.

When acceptance is authorized, check all five element types, the table's
document labels and 5/3 row pagination, a count of 8, an average move of -1.86%,
missing values, grouped notes, keyboard navigation and a narrow viewport. These
numbers are static expectations, not recorded test results. Missing-result,
empty-result and unsafe-text/link handling also require acceptance. Stop on any
failure. The previously deferred NodeList type error remains outside this change.

## Charts — implementation prepared for manual acceptance

Preparing task 5 adds ECharts line, bar, candlestick and heatmap rendering to the
same `renderScreen(ui, results)` entry point. Open `/charts` after preparing the
browser assets and restarting the server. `/api/chart-example` validates a fixed
invented document and runs its sort operations through the real engine. It uses
six fictional daily observations and nine fictional score rows, explicitly asks
for the UI's relations, contacts no external service and writes no database.
It does not run imported My Apps applications.

The renderer follows the existing Chart schema: `from`, `x`, `y`, `stacked`,
`ohlc` and `heat`. Category order follows result order; dates remain strings and
are not shifted into a browser time zone. The schema has no separate series-label
fields, so series and the chart source table use the selected column names.
Candles map named fields into open/close/low/high order. Invalid or incomplete
candles leave a gap. Missing values, non-numeric values and numeric strings are
not coerced to zero or rounded into chart coordinates. Exact source strings remain
available in the data table. Duplicate categories (or heatmap cells) produce an
explicit message instead of being silently combined. Results above 5,000 rows
require an upstream limit; the accessible source table displays up to 100 rows.

Charts use the shared theme and price-convention variables, with canvas tooltips
instead of interpreting result text as HTML. Heatmaps anchor mixed-sign values
around a neutral zero. Long line/bar/candlestick results have a horizontal zoom
slider. Missing results, missing columns and empty results show an explanation.
The local ECharts load can fail without removing the source data table.

After inserting a returned screen into the document, call
`mountScreenCharts(screen)`. Before replacing or removing it, call
`disposeScreenCharts(screen)`. Both are exported from `web/src/screen-elements.ts`.
The example client follows this lifecycle, including browser page restoration.
Container resizing and root theme/convention changes update mounted charts.
This supports the existing attributes; it does not implement task 6's theme picker.

Manual acceptance checklist (expected values, not recorded results):

1. On `/charts`, all four charts appear, and their data tables open with a keyboard.
   Hover to inspect values and toggle Actual/Plan through the legends.
2. The line chart has six dates. Actual is missing on January 7 and is zero on
   January 8; Plan remains present. The missing Actual point leaves a gap.
3. The stacked bars total 20, 26, 12, 9, 29 and 27, in date order. January 7's
   missing Actual value is still shown as missing in the source table.
4. Under the default Chinese convention, January 5 is a rising red candle
   (open 10, close 13, low 9, high 14); January 6 falls and is green. January 7
   is flat; January 8 has no candle; January 9 rises and January 12 falls.
5. The heatmap has three days and three groups, eight numeric cells and one gap
   (Birch, January 6). Amber on January 6 is a real zero. Scores range from -4 to 4.
6. Resize to a narrow viewport; charts fit their panels and panels form one column.
   Refresh, follow Back to My Apps, then use browser Back to check restoration.
7. Recheck `/screen-elements` and `/gate1`. My Apps continues to open saved details.

Missing-result/column, duplicate-category, all-empty and resource-load failure
paths also need acceptance beyond this fixed example. No browser acceptance or
full `verify` pass is claimed for task 5. The deferred NodeList issue is unchanged.

## Scheduled execution foundation — implementation awaiting verification

The platform now has storage and an explicitly invoked, single-run entry point
for the first three scheduler integration steps. This code has not yet been
type-checked, built or tested. It does not start a scheduling loop, expose new
HTTP endpoints, run applications on import, or connect the My Apps Run button.
Cron calculation, trading-calendar triggers, restart recovery, catch-up policy
and alert delivery remain separate work.

On the first storage operation, a transaction upgrades a recognized version 1
Blocks database to version 2, adding `scheduled_tasks` and `executions`. Existing
applications, runs and state are retained. New databases use the same migration
path; unsupported or foreign databases are rejected. The migration has not been
executed as part of preparing this change. The previous version of the platform
does not understand a version 2 database.

The existing eight storage interfaces remain unchanged. New module interfaces
are exported from `src/platform/index.ts`:

- `createScheduledTask(appId, profile, triggerIndex)` stores one declared
  `schedule` or `market` trigger, disabled with no next execution time. A second
  task for the same application trigger is rejected. Manual and alert triggers
  are not accepted by this entry point.
- `getScheduledTask(id, profile)` and `listScheduledTasks(profile)` read tasks
  only for the selected profile.
- `configureScheduledTask(id, profile, { enabled, nextRunAt })` stores an explicit
  next occurrence; it does not compute it. Times use canonical UTC strings such
  as `2026-10-14T08:00:00.000Z`. The declared trigger retains its own time zone.
  An enabled task must be configured with a next occurrence.
- `runSavedApplication({ appId, profile, runId?, params?, scheduled?, adapter?,
  allowInventedData?, signal? })` invokes one saved application through
  `runForScreen`. For a scheduled invocation, `scheduled` contains `taskId` and
  `scheduledFor`; the task must be enabled, match the application's version and
  next occurrence, and be due. It never waits for a future occurrence.
- `listExecutionAttempts(profile)` shows persistent running and finished
  attempts. Attempts are distinct from completed `RunRecord` objects.

The state object convention is `{ params?, bindings?, mappings?, carry?, ... }`.
Run parameters resolve in this order: explicit overrides, saved `params`, then
document defaults. Unknown settings, missing values and values outside the
declared types/ranges/options are rejected with a failed run record. Per-run
overrides are recorded, not written over the saved settings. The binding and
mapping objects are passed to the explicit data adapter; production binding is
not implemented here.

The execution entry point checks application ownership before claiming work.
It records the application version and actual start time, plus the planned
time for scheduled invocations. One database constraint permits only one running
execution per application, across manual and scheduled calls and across
processes. Another permits only one attempt per task and planned time. Supply
and retain a `runId` for manual request retries; a fresh id represents a new run.
Repeat calls return `in_progress` or the previous `completed` record with
`reused: true`. Different work against a running application returns `busy`.
Reusing an id with different inputs is rejected.

Data resolution, validation and engine failures become failed run records.
The engine trace's undefined optional step fields are omitted at the platform
boundary; all remaining stored values still pass the strict JSON encoder.
Results, trace, effective parameters, data-source labels and dataset versions
are retained in the run record. An adapter may supply an `asOfDate`; no date is
invented when it does not. No output values are converted for display here.

For `ok` or `partial`, an available `newState` replaces only `state.carry`, while
preserving the latest settings, mappings, bindings and other state fields.
Failed runs never update carry. If another writer changes carry during a run,
the run is recorded as failed with `E_STATE_CHANGED` instead of overwriting it.
The run record, carry update, execution completion and task's last-run markers
are saved in one transaction. Completing the configured occurrence clears its
`nextRunAt`; the future scheduler must calculate and configure the next one.
A newer occurrence or pause configured while the run was active is preserved.

Storage failures propagate instead of reporting success. The unfinished claim
remains visible and prevents an automatic rerun. A process crash likewise leaves
a `running` attempt; there is no automatic unlock, retry, or recovery policy yet.
Do not describe this foundation as restart recovery or exactly-once execution.

### Explicit invented data adapter

`src/platform/invented-execution.ts` exports `inventedScheduledDocument()` and
`inventedExecutionAdapter()`. The document has one numeric scale setting and two
fictional values, 12 and 8, supplied separately by the adapter. The adapter only
accepts that normalized example document's version, never an arbitrary imported
application. It uses no external service. Execution with an invented adapter
requires `allowInventedData: true` and rejects model steps so that the example
does not make model calls. No adapter is selected automatically.

The following is a module integration example to run only when execution is
authorized, from the repository root in a suitable TypeScript entry file:

```ts
import { randomUUID } from 'node:crypto';
import { saveApp, runSavedApplication } from './src/platform/index.ts';
import { inventedScheduledDocument, inventedExecutionAdapter } from './src/platform/invented-execution.ts';

const profile = 'invented-scheduler-example';
const app = await saveApp(inventedScheduledDocument(), profile);
const runId = randomUUID(); // Keep this id for retries of this request.
const reply = await runSavedApplication({
  appId: app.id, profile, runId,
  adapter: inventedExecutionAdapter(), allowInventedData: true,
  params: { scale: 2 },
});
// Expected total: 40. This is an expectation, not a recorded acceptance result.
// reply.kind distinguishes completed, in_progress and busy.
```

These records use a separate explicit profile; they do not appear in a browser's
My Apps library unless the host integration deliberately uses its owning profile.
Every invented execution includes an invented-data source label and warning.
Without an adapter or explicit permission, the entry point records a failure;
it never supplies fixtures to a real application as a fallback.

Acceptance remains pending: version 1 migration with existing records, independent
process persistence and competing claims, ownership checks, duplicate occurrence
handling, failed resolution, result/trace serialization, successful and failed
carry updates, concurrent settings edits, transactional rollback and interrupted
attempts. Tests for the later timer/recovery features are not covered by this stage.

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

This version provides the Express startup entry point, persistent storage,
the My Apps shell and the configuration and external-service check. My Apps
loads `/assets/app.js`; its HTML loads `/assets/theme.css` and
`/assets/platform.css` through separate stylesheet links. `/gate1`,
`/screen-elements` and `/charts` run fixed invented examples through the engine.
Application creation, data binding and execution for saved My Apps applications
are not integrated.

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

`src/api/routes-apps.ts` now has `STUB = false` and exports an array containing
the Express router, mounted directly by `src/server.ts`:

- `GET /api/apps` returns `{ apps }`, containing summaries for the browser's
  local profile, newest first. A first read issues the profile cookie.
- `GET /api/apps/:id` returns `{ app }` with the saved document and version.
  Missing apps and apps owned by another profile both return 404.
- `POST /api/apps/import` accepts raw UTF-8 document text with `text/plain` or
  `application/json`, up to 1 MiB. It requires the profile cookie and
  `X-Blocks-Request: 1`; an Origin header, if present, must match the server.
  The browser supplies these automatically. A valid import returns 201 with
  `{ app, warnings }`. Code fences and the optional `$schema` export envelope
  are handled by the shared validator; only its normalized document is stored.

The API does not accept profile selection in a query or request body and never
returns the stored profile identifier. Responses use `Cache-Control: no-store`.
Failures return `{ error: { code, message, issues? } }`: invalid documents use
422, oversized files 413 and unavailable storage 503. Import does not call the
data resolver, execute calculations or activate triggers.

The shared route aggregator and ownership of `src/api/index.ts` still require
team agreement. No other team's routes are mounted by this change.

`web/src/app-types.ts` re-exports the real document and element types for the
frontend. The shared `web/src/theme.css` provides every agreed visual variable
for `daylight`, `night`, `paper` and `desk`. The initial theme is `daylight`;
price colors default to the required `cn` convention. Set `data-theme` and
`data-convention` independently on the document root. Interface and chart code
must use these variables instead of defining their own colors or pixel sizes.
