# Blocks Installation and Startup

## Prerequisites

- Node.js 24 and npm.
- Access to the npm registry when dependencies need to be installed.

The project declares Node 24 in `.node-version` and `package.json`. A version
file does not change the active runtime by itself. The startup launcher uses an
available Node 24 executable without changing the computer's default runtime.

## Start the server

From the repository directory, run:

```sh
npm run go
```

When Express is missing, this command installs runtime dependencies from
`package-lock.json` before starting the server. Open `http://127.0.0.1:3000` in
your browser. Keep the terminal running while using the server. Press Ctrl+C
to stop it.

If Node 24 is not on the command path or in a standard installation location,
set `BLOCKS_NODE_PATH` to its executable:

```sh
BLOCKS_NODE_PATH=/path/to/node24 npm run go
```

To select a different port:

```sh
BLOCKS_PORT=3001 npm run go
```

## Verify startup

The home page confirms that the server is running. `GET /health` returns the
server status and Node version. Unavailable endpoints return a JSON error.

## Development checks

With Node 24 active, install development dependencies and run the type checker:

```sh
npm ci
npm run typecheck
```

## Configuration and service verification

Set `TUSHARE_TOKEN` and `GITEE_AI_API_KEY` in the terminal environment without
writing their values to source files or shell history. Run:

```sh
npm run check
```

The command selects Node 24, checks Express and dependency-lock consistency,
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
the configuration and external-service check.
Application creation, data access, execution, and storage are not integrated.
