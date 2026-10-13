/**
 * Carrying out an application.
 *
 * Data in, steps in dependency order, relations out. The run owns one locked-down
 * in-memory database and closes it whatever happens, so a failed run leaks neither
 * memory nor a connection.
 *
 * A step that fails does not abort the run silently: the failure is recorded against
 * that step, the run's status becomes `failed`, and every step that already succeeded
 * keeps its result so the Inspect panel has something to show.
 */

import { RunContext, type QueryResult, type ResultColumn } from './context.ts';
import { createRelationFromRows, type IngestColumn } from './ingest.ts';
import { orderSteps, OrderError, type OrderableStep } from './order.ts';
import { checkSqlStep } from './sql.ts';
import { OPERATIONS, RUNNERS, OpCompileError, type CompiledStep, type OpCompileInput } from './ops/index.ts';
import { OPERATION_SHAPE } from '../app-schema/operations.ts';
import { identifiersOf } from './expr.ts';

/** A resolved data slice: the rows a requirement bound to. */
export type Slice = { columns: readonly IngestColumn[]; rows: readonly Record<string, unknown>[] };

export type StepRecord = {
  id: string;
  kind: string;
  op?: string;
  rowsOut: number;
  durationMs: number;
  failed?: string;
};

export type RunOutcome = {
  status: 'ok' | 'partial' | 'failed';
  steps: StepRecord[];
  /** The columns of every relation the run created, for inspection and for the screen. */
  relations: Map<string, readonly ResultColumn[]>;
  /** The rows of the relations that were asked for. */
  results: Map<string, QueryResult>;
  params: Map<string, unknown>;
  warnings: string[];
  failure?: string;
};

type Doc = {
  params?: { key: string; type: string; default?: unknown; list?: boolean }[];
  data?: { key: string }[];
  compute?: {
    id: string;
    kind: string;
    op?: string;
    input?: string | string[];
    params?: Record<string, unknown>;
    sql?: string;
    key?: boolean;
  }[];
};

/** Settings, resolved in the order the specification sets out: given, then default. */
export function resolveParams(
  doc: Doc,
  given: Record<string, unknown> = {},
): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const decl of doc.params ?? []) {
    out.set(decl.key, decl.key in given ? given[decl.key] : decl.default);
  }
  return out;
}

/** The relations a step takes as inputs: `input`, plus `join`'s right side. */
function declaredInputs(step: NonNullable<Doc['compute']>[number]): string[] {
  const out = typeof step.input === 'string' ? [step.input] : Array.isArray(step.input) ? [...step.input] : [];
  const right = step.params?.right;
  if (step.op === 'join' && typeof right === 'string' && !out.includes(right)) out.push(right);
  return out;
}

/** What relations a step reads. */
function depsOf(step: NonNullable<Doc['compute']>[number]): string[] {
  const deps: string[] = [];
  if (typeof step.input === 'string') deps.push(step.input);
  else if (Array.isArray(step.input)) deps.push(...step.input);

  // `join`, `adjust_price` and `factor` name a second relation in their parameters
  // rather than in `input`.
  for (const key of ['right', 'factor_table', 'universe']) {
    const extra = step.params?.[key];
    if (typeof extra === 'string' && !deps.includes(extra)) deps.push(extra);
  }

  return deps;
}

/**
 * Single-value steps a step's formulas name. They are not inputs, but they must run first:
 * without this edge a formula declared before the `irr` it reads ran first and failed
 * with an unknown name. Only ids of single-value steps count, so a column that happens to
 * share a step's name adds no false dependency.
 */
function scalarRefs(
  step: NonNullable<Doc['compute']>[number],
  all: NonNullable<Doc['compute']>,
): string[] {
  const scalarIds = new Set(all
    .filter((s) => s.id !== step.id && s.kind === 'operation' && s.op
      && OPERATION_SHAPE[s.op as keyof typeof OPERATION_SHAPE]?.output === 'scalar')
    .map((s) => s.id));
  if (scalarIds.size === 0) return [];

  const formulas: string[] = [];
  const where = step.params?.where;
  if (typeof where === 'string') formulas.push(where);
  const cols = step.params?.columns;
  if (cols && typeof cols === 'object' && !Array.isArray(cols)) {
    for (const v of Object.values(cols)) if (typeof v === 'string') formulas.push(v);
  }

  const found = new Set<string>();
  for (const f of formulas) {
    for (const name of identifiersOf(f)) {
      if (scalarIds.has(name)) found.add(name);
    }
  }
  return [...found];
}

export async function runApplication(
  doc: Doc,
  options: {
    slices: Record<string, Slice>;
    params?: Record<string, unknown>;
    /** Relation names whose rows the caller wants back. Defaults to every step marked `key`. */
    want?: string[];
  },
): Promise<RunOutcome> {
  const params = resolveParams(doc, options.params);
  const steps = doc.compute ?? [];
  const warnings: string[] = [];
  const records: StepRecord[] = [];
  const relations = new Map<string, readonly ResultColumn[]>();
  const results = new Map<string, QueryResult>();

  const ctx = await RunContext.create();

  try {
    // ---- data in
    for (const req of doc.data ?? []) {
      const slice = options.slices[req.key];
      if (!slice) {
        return {
          status: 'failed', steps: records, relations, results, params, warnings,
          failure: `no data was bound to '${req.key}'`,
        };
      }
      const loaded = await createRelationFromRows(ctx, req.key, slice.columns, slice.rows);
      relations.set(req.key, slice.columns.map((c) => ({ name: c.name, type: c.type })));
      for (const [column, lost] of Object.entries(loaded.coercedToNull)) {
        warnings.push(`${lost} value(s) in '${req.key}.${column}' could not be read and are blank`);
      }
    }

    // ---- order
    let ordered: OrderableStep[];
    try {
      ordered = orderSteps(
        steps.map((s) => ({ id: s.id, deps: [...depsOf(s), ...scalarRefs(s, steps)] })),
        relations.keys(),
      );
    } catch (e) {
      return {
        status: 'failed', steps: records, relations, results, params, warnings,
        failure: e instanceof OrderError ? e.message : String(e),
      };
    }

    // ---- run
    const byId = new Map(steps.map((s) => [s.id, s]));
    /** Single values produced so far (e.g. `irr`), usable by id in later formulas. */
    const scalars = new Map<string, unknown>();

    for (const { id } of ordered) {
      const step = byId.get(id);
      if (!step) continue;

      const t0 = Date.now();
      try {
        ctx.checkDeadline();
        const sql = await compileStep(ctx, step, relations, params, scalars);
        await ctx.query(`CREATE TABLE "${id.replace(/"/g, '""')}" AS ${sql.sql}`, sql.bindings as never[]);

        const shape = await ctx.query(`SELECT * FROM "${id.replace(/"/g, '""')}" LIMIT 0`);
        relations.set(id, shape.columns);

        const counted = await ctx.query(`SELECT count(*) AS n FROM "${id.replace(/"/g, '""')}"`);

        if (step.kind === 'operation' && step.op && OPERATION_SHAPE[step.op as keyof typeof OPERATION_SHAPE]?.output === 'scalar') {
          const one = await ctx.query(`SELECT * FROM "${id.replace(/"/g, '""')}" LIMIT 2`);
          const col = one.columns[0]?.name;
          if (one.rows.length !== 1 || one.columns.length !== 1 || col === undefined) {
            throw new OpCompileError(`step '${id}' should produce one value, but produced ${one.rows.length} row(s) of ${one.columns.length} column(s)`);
          }
          scalars.set(id, one.rows[0]![col]);
        }
        records.push({
          id, kind: step.kind, op: step.op,
          rowsOut: Number(counted.rows[0]?.n ?? 0),
          durationMs: Date.now() - t0,
        });
      } catch (e) {
        records.push({
          id, kind: step.kind, op: step.op, rowsOut: 0,
          durationMs: Date.now() - t0,
          failed: e instanceof Error ? e.message : String(e),
        });
        return {
          status: 'failed', steps: records, relations, results, params, warnings,
          failure: `step '${id}' failed: ${e instanceof Error ? e.message : String(e)}`,
        };
      }
    }

    // ---- what the caller asked for
    const want = options.want ?? steps.filter((s) => s.key).map((s) => s.id);
    for (const name of want) {
      if (!relations.has(name)) {
        warnings.push(`nothing produced a relation called '${name}'`);
        continue;
      }
      results.set(name, await ctx.query(`SELECT * FROM "${name.replace(/"/g, '""')}"`));
    }

    return {
      status: warnings.length > 0 ? 'partial' : 'ok',
      steps: records, relations, results, params, warnings,
    };
  } finally {
    ctx.close();
  }
}

/**
 * Check a step's SQL in a database that contains only the relations it declared.
 *
 * The tables are created empty and the statement is only prepared, never run, so this is
 * a parse-and-bind check and nothing more.
 */
async function checkSqlInIsolation(
  sql: string,
  declared: readonly string[],
  relations: Map<string, readonly ResultColumn[]>,
): Promise<{ message: string; hint?: string }[]> {
  const scratch = await RunContext.create();
  try {
    for (const name of declared) {
      const columns = relations.get(name);
      if (!columns) {
        return [{
          message: `step reads '${name}', which the run has not created`,
          hint: 'name a data requirement key or an earlier step id',
        }];
      }
      const decls = columns
        .map((c) => `"${c.name.replaceAll('"', '""')}" ${safeTypeName(c.type)}`)
        .join(', ');
      await scratch.query(`CREATE TABLE "${name.replaceAll('"', '""')}" (${decls})`);
    }
    return await checkSqlStep((scratch as unknown as { connection: never }).connection, sql);
  } finally {
    scratch.close();
  }
}

/**
 * A column type name, reduced to something that cannot carry syntax.
 *
 * The names come from the engine's own description of a relation it already built, but
 * they are written into a CREATE TABLE here, so anything unexpected becomes VARCHAR
 * rather than being trusted.
 */
function safeTypeName(type: string): string {
  return /^[A-Za-z][A-Za-z0-9 _]*(\(\d+(,\s*\d+)?\))?$/.test(type) ? type : 'VARCHAR';
}

async function compileStep(
  ctx: RunContext,
  step: NonNullable<Doc['compute']>[number],
  relations: Map<string, readonly ResultColumn[]>,
  params: Map<string, unknown>,
  scalars: Map<string, unknown>,
): Promise<{ sql: string; bindings: unknown[] }> {
  if (step.kind === 'sql') {
    if (typeof step.sql !== 'string') {
      throw new OpCompileError(`step '${step.id}' is a SQL step but carries no SQL`);
    }

    /**
     * Checked against a context holding ONLY this step's declared relations, and holding
     * them empty.
     *
     * It used to be checked against the run's own connection, which holds every relation
     * loaded so far — so a step declaring `public` could read `secret` and the gate saw
     * nothing wrong. Found in review, 2026-10-14. The scratch database costs almost
     * nothing because the tables are created with no rows; all it has to do is make a
     * name either resolve or fail.
     */
    const declared = depsOf(step);
    const problems = await checkSqlInIsolation(step.sql, declared, relations);
    if (problems.length > 0) {
      throw new OpCompileError(problems[0]!.message, problems[0]!.hint);
    }
    return { sql: step.sql, bindings: [] };
  }

  if (step.kind !== 'operation') {
    throw new OpCompileError(
      `step '${step.id}' is of kind '${step.kind}', which is not implemented yet`,
      'use an operation or a SQL step',
    );
  }

  const input: OpCompileInput = {
    // The declared inputs, plus `join`'s right side. `adjust_price` and `factor` read
    // their extra relation by name. Built from `input` itself rather than by removing
    // names from the dependencies: a universe that is the input's own relation removed
    // the input as well.
    inputs: declaredInputs(step),
    columns: relations,
    params,
    scalars,
  };

  const runner = step.op ? RUNNERS[step.op] : undefined;
  if (runner) {
    return runner(step.params as never, input, (q: CompiledStep) => ctx.query(q.sql, q.bindings as never[]));
  }

  const compiler = step.op ? OPERATIONS[step.op] : undefined;
  if (!compiler) {
    throw new OpCompileError(
      `operation '${step.op}' is not implemented yet`,
      `available: ${Object.keys(OPERATIONS).sort().join(', ')}`,
    );
  }

  return compiler(step.params as never, input);
}
