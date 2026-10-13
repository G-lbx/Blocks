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
import { OPERATIONS, OpCompileError, type OpCompileInput } from './ops/index.ts';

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

/** What relations a step reads. */
function depsOf(step: NonNullable<Doc['compute']>[number]): string[] {
  const deps: string[] = [];
  if (typeof step.input === 'string') deps.push(step.input);
  else if (Array.isArray(step.input)) deps.push(...step.input);

  // `join` names its second relation in its parameters rather than in `input`.
  const right = step.params?.right;
  if (typeof right === 'string' && !deps.includes(right)) deps.push(right);

  return deps;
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
        steps.map((s) => ({ id: s.id, deps: depsOf(s) })),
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

    for (const { id } of ordered) {
      const step = byId.get(id);
      if (!step) continue;

      const t0 = Date.now();
      try {
        ctx.checkDeadline();
        const sql = await compileStep(ctx, step, relations, params);
        await ctx.query(`CREATE TABLE "${id.replace(/"/g, '""')}" AS ${sql.sql}`, sql.bindings as never[]);

        const shape = await ctx.query(`SELECT * FROM "${id.replace(/"/g, '""')}" LIMIT 0`);
        relations.set(id, shape.columns);

        const counted = await ctx.query(`SELECT count(*) AS n FROM "${id.replace(/"/g, '""')}"`);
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

  const compiler = step.op ? OPERATIONS[step.op] : undefined;
  if (!compiler) {
    throw new OpCompileError(
      `operation '${step.op}' is not implemented yet`,
      `available: ${Object.keys(OPERATIONS).sort().join(', ')}`,
    );
  }

  const input: OpCompileInput = {
    inputs: depsOf(step),
    columns: relations,
    params,
    scalars: new Map(),
  };

  return compiler(step.params as never, input);
}
