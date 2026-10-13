# Shared interfaces

**This file is the agreement between the three work areas.** It is the only file more than one person touches.

Rules: **add** things, never rename, never delete. Change only your own section. Commit a change to this file **on its own**, message starting `contract:`, and announce it in chat.

Node runs our TypeScript by stripping types, so: **no `enum`, no `namespace`, no constructor parameter properties, no decorators.** Use a `const` object plus a union type.

---

## 0. Stubs — do this in your first hour

Create every file you own at its real path, exporting every function below with a fake return:

```ts
export const STUB = true;
export async function listDatasets(): Promise<Dataset[]> {
  return [];                   // real version later
}
```

Everyone then imports real paths from the start, and no import ever changes.

---

## 1. Data — owner: Rachel · `src/data/`

```ts
export type FieldType = 'text' | 'number' | 'date' | 'boolean';

export type FieldSpec = {
  name: string;              // exact column name in the data
  label: string;             // human readable
  type: FieldType;
  unit?: string;             // omit if unknown
  nullable: boolean;
};

export type Dataset = {
  id: string;                // 'tushare:daily' or 'user:a1b2c3'
  name: string;
  source: 'tushare' | 'upload';
  fields: FieldSpec[];
  coverageStart?: string;    // 'YYYY-MM-DD'
  coverageEnd?: string;
  rowCount?: number;
  notes?: string;
};

// What an application says it needs. Holds NO data.
export type DataRequirement = {
  key: string;               // the name the application refers to it by
  fields: { name: string; type: FieldType; required: boolean }[];
  datasetHint?: string;
};

export type RequirementReport = {
  key: string;
  status: 'satisfied' | 'needs_mapping' | 'unsatisfiable';
  boundDatasetId?: string;
  mapping?: Record<string, string>;      // required field -> user's column
  problems: { field: string; code: string; message: string }[];
};

export type SliceRequest = {
  datasetId: string;
  fields: string[];
  dateFrom?: string;
  dateTo?: string;
  filter?: Record<string, string | number>;
  limit?: number;            // capped at 200000
};

export type Slice = {
  schema: FieldSpec[];
  rows: unknown[][];         // row-major, order matches schema
  asOfDate?: string;         // latest closed trading day included
  datasetVersion: string;
};

export async function listDatasets(): Promise<Dataset[]>;
export async function getDataset(id: string): Promise<Dataset | null>;
export async function registerUpload(filePath: string, name: string): Promise<Dataset>;
export async function resolveSlice(req: SliceRequest): Promise<Slice>;
export async function checkRequirements(
  reqs: DataRequirement[],
  bindings?: Record<string, string>,
  mappings?: Record<string, Record<string, string>>,
): Promise<RequirementReport[]>;

export async function isTradingDay(date: string): Promise<boolean>;
export async function nextTradingDay(after: string): Promise<string>;
export async function marketTimes(date: string): Promise<{ open: string; close: string } | null>;
```

---

## 2. The application document — owner: Abdur · `src/app-schema/`

```ts
export type ParamDecl = {
  key: string;
  label: string;
  type: FieldType;
  default?: unknown;
  min?: number;
  max?: number;
  options?: { value: string; label: string }[];
};

export type ComputeStep = {
  id: string;                  // unique; also the relation name
  kind: 'operation' | 'sql' | 'expression' | 'ai' | 'code';
  [k: string]: unknown;        // kind-specific, validated by the schema
  key?: boolean;               // show in the Inspect panel
};

export type TriggerSpec =
  | { kind: 'manual' }
  | { kind: 'schedule'; cron: string }
  | { kind: 'market'; at: 'open' | 'close'; offsetMinutes: number };

export type AppDocument = {
  meta: { name: string; description: string; spec_version: string };
  params: ParamDecl[];
  data: DataRequirement[];
  compute: ComputeStep[];
  triggers: TriggerSpec[];
  ui: { root: string; elements: Record<string, unknown> };
};

export type ValidationError = {
  severity: 'error' | 'warning';
  code: string;
  pointer: string;             // JSON pointer, e.g. '/compute/2/kind'
  section: 'meta' | 'params' | 'data' | 'compute' | 'triggers' | 'ui';
  message: string;             // English only
  expected?: string;
  received?: string;
  hint?: string;
};

export type ValidationResult =
  | { ok: true; document: AppDocument }
  | { ok: false; errors: ValidationError[] };

export function validateApplication(input: unknown): ValidationResult;
export function appVersion(doc: AppDocument): string;    // hash, includes params
```

---

## 3. Running — owner: Abdur · `src/compute/` · used by Cilian

```ts
export type RunStatus = 'ok' | 'partial' | 'failed';

export type RunResult = {
  status: RunStatus;
  outputs: Record<string, { schema: FieldSpec[]; rows: unknown[][] }>;
  failure?: { code: string; message: string; stepId?: string };
  asOfDate?: string;
  startedAt: string;
  durationMs: number;
};

export type RunTrace = {
  sources: { key: string; datasetId: string; fields: string[] }[];
  steps: { id: string; kind: string; detail: string; key: boolean }[];
  params: Record<string, unknown>;
};

export async function runApplication(
  doc: AppDocument,
  params: Record<string, unknown>,
): Promise<{ result: RunResult; trace: RunTrace }>;
```

---

## 4. Storage — owner: Cilian · `src/platform/`

```ts
export type StoredApp = {
  id: string;
  doc: AppDocument;
  version: string;
  createdAt: string;
  updatedAt: string;
  profile: string;             // which local profile owns it
};

export type RunRecord = {
  id: string;
  appId: string;
  appVersion: string;
  startedAt: string;
  status: RunStatus;
  params: Record<string, unknown>;
  result?: RunResult;
  failure?: { code: string; message: string };
  asOfDate?: string;
};

export async function saveApp(doc: AppDocument, profile: string): Promise<StoredApp>;
export async function listApps(profile: string): Promise<StoredApp[]>;
export async function getApp(id: string): Promise<StoredApp | null>;
export async function deleteApp(id: string): Promise<void>;

export async function saveRun(rec: RunRecord): Promise<void>;
export async function listRuns(appId: string, limit?: number): Promise<RunRecord[]>;

// Last values the user set, plus the escape hatch's carry-forward store.
export async function getState(appId: string, profile: string): Promise<Record<string, unknown>>;
export async function setState(appId: string, profile: string, v: Record<string, unknown>): Promise<void>;
```

---

## 5. Adding a route without touching anyone else's file

`src/api/index.ts` imports one file per area. You edit only your own.

```ts
import { dataRoutes }     from './routes-data.ts';      // Rachel
import { appRoutes }      from './routes-apps.ts';      // Cilian
import { generateRoutes } from './routes-generate.ts';  // Abdur

export const allRoutes = [...dataRoutes, ...appRoutes, ...generateRoutes];
```

---

## 6. Applies to everyone

- **Row limit:** `resolveSlice` never returns more than 200,000 rows.
- **English only** for interface text and error messages.
- Secrets come from environment variables, read in one file only.
- Application code never reads the filesystem and never makes its own network calls.
