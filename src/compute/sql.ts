/**
 * The gate every raw SQL step passes before it is allowed to run.
 *
 * A document may contain SQL written by a model or by a stranger, so this is a security
 * boundary and C12 rests on it. The checks are layered, cheapest first, and none of them
 * is string matching against a list of bad words — the first three ask the engine's own
 * parser what the statement is.
 *
 * What the spec proposed does not work. `json_serialize_sql` refuses a bound parameter,
 * so using it would mean interpolating the untrusted SQL into another statement, which is
 * the one thing we will not do. `extractStatements` is used instead. Note that it reports
 * only the statement *count*: the type comes from preparing the statement and reading
 * `statementType`, which the earlier note in STATE.md got wrong.
 *
 * The last check is the interesting one. Rather than extracting a parse tree to find which
 * tables a statement reads, the statement is prepared against a context that contains
 * only the relations the step declared. Anything else it names cannot resolve, so prepare
 * fails and the step is refused. That gives the spec's rule 4 with no parse tree at all.
 */

import type { DuckDBConnection } from '@duckdb/node-api';

/** `statementType` for a SELECT. A PRAGMA reports this too, which is why rule 3 exists. */
const STATEMENT_TYPE_SELECT = 1;

export type SqlProblem = { code: string; message: string; hint?: string };

/**
 * Table functions a step may call.
 *
 * All three generate rows from their arguments and touch nothing outside the query.
 * Everything else is refused, including the engine's own metadata functions: they expose
 * settings and schema, and a step has no business reading either.
 */
const ALLOWED_TABLE_FUNCTIONS = new Set(['range', 'generate_series', 'unnest']);

/**
 * Strip comments and string literals before any textual inspection.
 *
 * Without this, a table name inside a comment or a quoted string is mistaken for a real
 * one, and — worse — a keyword hidden in a comment slips past the leading-keyword check.
 */
export function stripCommentsAndStrings(sql: string): string {
  let out = '';
  let i = 0;

  while (i < sql.length) {
    const two = sql.slice(i, i + 2);

    if (two === '--') {
      const nl = sql.indexOf('\n', i);
      i = nl === -1 ? sql.length : nl;
      continue;
    }
    if (two === '/*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 2;
      out += ' ';
      continue;
    }
    if (sql[i] === "'") {
      i++;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") { i += 2; continue; }
        if (sql[i] === "'") { i++; break; }
        i++;
      }
      out += "''";
      continue;
    }
    if (sql[i] === '"') {
      // A quoted identifier is kept: it is a name, not a value.
      const start = i;
      i++;
      while (i < sql.length) {
        if (sql[i] === '"' && sql[i + 1] === '"') { i += 2; continue; }
        if (sql[i] === '"') { i++; break; }
        i++;
      }
      out += sql.slice(start, i);
      continue;
    }

    out += sql[i];
    i++;
  }

  return out;
}

/** Every function called in a FROM or JOIN position, lower-cased. */
export function tableFunctionsIn(sql: string): string[] {
  const clean = stripCommentsAndStrings(sql);
  const found: string[] = [];
  const re = /\b(?:from|join)\s+([a-z_][a-z0-9_]*)\s*\(/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean)) !== null) {
    if (m[1]) found.push(m[1].toLowerCase());
  }
  return found;
}

/**
 * Check one SQL step.
 *
 * `allowedRelations` is what the step declared as its input. The statement is prepared
 * against `connection`, which must be a context in which only those relations exist.
 */
export async function checkSqlStep(
  connection: DuckDBConnection,
  sql: string,
): Promise<SqlProblem[]> {
  const trimmed = sql.trim();
  if (trimmed === '') {
    return [{ code: 'E_BAD_SQL', message: 'the SQL is empty' }];
  }

  // 1. Does it parse at all, and is it one statement?
  let extracted: { count: number; prepare: (i: number) => Promise<unknown> };
  try {
    extracted = (await connection.extractStatements(trimmed)) as never;
  } catch (e) {
    return [{
      code: 'E_BAD_SQL',
      message: `the SQL could not be parsed: ${oneLine(e)}`,
      hint: 'a step is a single SELECT or WITH statement',
    }];
  }

  if (extracted.count === 0) {
    return [{ code: 'E_BAD_SQL', message: 'the SQL contains no statement' }];
  }
  if (extracted.count > 1) {
    return [{
      code: 'E_BAD_SQL',
      message: `a step must be one statement, but this is ${extracted.count}`,
      hint: 'split the work across steps, one statement each',
    }];
  }

  // 3. The leading keyword, before the type check, because a PRAGMA reports as a SELECT.
  const lead = stripCommentsAndStrings(trimmed).trimStart().slice(0, 12).toLowerCase();
  if (!/^(select|with)\b/.test(lead)) {
    return [{
      code: 'E_BAD_SQL',
      message: 'a step must begin with SELECT or WITH',
      hint: 'a PRAGMA reports itself to the parser as a SELECT, so the keyword is checked too',
    }];
  }

  // 4. Only the three pure table functions.
  const offending = tableFunctionsIn(trimmed).filter((f) => !ALLOWED_TABLE_FUNCTIONS.has(f));
  if (offending.length > 0) {
    return [{
      code: 'E_BAD_SQL',
      message: `a step may not call the table function '${offending[0]}'`,
      hint: `only ${[...ALLOWED_TABLE_FUNCTIONS].join(', ')} may be called in a FROM clause`,
    }];
  }

  // 2 and 5. The engine's own verdict: the statement type, and whether every name it
  // uses resolves against a context holding only the step's declared relations.
  try {
    const prepared = (await extracted.prepare(0)) as { statementType: number; destroySync?: () => void };
    try {
      if (prepared.statementType !== STATEMENT_TYPE_SELECT) {
        return [{
          code: 'E_BAD_SQL',
          message: 'a step must be a query, not a statement that changes anything',
          hint: 'write a single SELECT or WITH',
        }];
      }
    } finally {
      prepared.destroySync?.();
    }
  } catch (e) {
    return [{
      code: 'E_BAD_SQL',
      message: `the SQL refers to something this step cannot use: ${oneLine(e)}`,
      hint: 'a step may read only the relations named in its own input',
    }];
  }

  return [];
}

function oneLine(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  return text.split('\n')[0]?.trim() ?? 'unknown error';
}
