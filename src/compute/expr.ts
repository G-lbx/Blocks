import jsep from 'jsep';
import { issue, type ValidationIssue } from '../validate/errors.ts';

/**
 * A formula: one line, for example `(close - open) / open`.
 *
 * Used in `filter.where`, in `derive.columns` and in alert conditions. It is parsed with
 * jsep and then walked by us. Only seven node kinds are accepted, and a function call
 * only when the name is in the list below. Identifiers resolve from a plain Map, never by
 * reading a property off a JavaScript object, so there is no prototype-pollution shape to
 * defend against.
 */

/* ------------------------------------------------------------------ *
 * jsep configuration
 * ------------------------------------------------------------------ */

let configured = false;

/** `and`, `or` and `not` are what a person writes. jsep does not know them by default. */
export function configureJsep(): void {
  if (configured) return;
  jsep.addBinaryOp('and', 2);
  jsep.addBinaryOp('or', 1);
  jsep.addUnaryOp('not');
  // Bitwise operators are meaningless on prices and are removed rather than rejected
  // later, so they never reach the walker at all.
  for (const op of ['|', '^', '&', '<<', '>>', '>>>']) jsep.removeBinaryOp(op);
  jsep.removeUnaryOp('~');
  configured = true;
}

/* ------------------------------------------------------------------ *
 * the allow-lists
 * ------------------------------------------------------------------ */

/** Function name to its allowed argument count, and how it is written in SQL. */
type Fn = { arity: number | [number, number]; sql: (args: string[]) => string };

export const FUNCTIONS: Record<string, Fn> = {
  abs: { arity: 1, sql: (a) => `abs(${a[0]})` },
  // SQL `min`/`max` are aggregates; the row-wise forms are `least` and `greatest`.
  min: { arity: [2, 8], sql: (a) => `least(${a.join(', ')})` },
  max: { arity: [2, 8], sql: (a) => `greatest(${a.join(', ')})` },
  round: { arity: [1, 2], sql: (a) => `round(${a.join(', ')})` },
  floor: { arity: 1, sql: (a) => `floor(${a[0]})` },
  ceil: { arity: 1, sql: (a) => `ceiling(${a[0]})` },
  sqrt: { arity: 1, sql: (a) => `sqrt(${a[0]})` },
  log: { arity: 1, sql: (a) => `ln(${a[0]})` },
  exp: { arity: 1, sql: (a) => `exp(${a[0]})` },
  pow: { arity: 2, sql: (a) => `power(${a[0]}, ${a[1]})` },
  coalesce: { arity: [2, 8], sql: (a) => `coalesce(${a.join(', ')})` },
  if_null: { arity: 2, sql: (a) => `coalesce(${a[0]}, ${a[1]})` },
  clamp: { arity: 3, sql: (a) => `least(greatest(${a[0]}, ${a[1]}), ${a[2]})` },
  len: { arity: 1, sql: (a) => `length(${a[0]})` },
  upper: { arity: 1, sql: (a) => `upper(${a[0]})` },
  lower: { arity: 1, sql: (a) => `lower(${a[0]})` },
  contains: { arity: 2, sql: (a) => `(strpos(${a[0]}, ${a[1]}) > 0)` },
  starts_with: { arity: 2, sql: (a) => `starts_with(${a[0]}, ${a[1]})` },
  /** `date_diff(later, earlier)` is whole days from the earlier date to the later one. */
  date_diff: { arity: 2, sql: (a) => `date_diff('day', ${a[1]}, ${a[0]})` },
};

/** Binary and logical operators, and how each is written in SQL. */
const BINARY_SQL: Record<string, string> = {
  '+': '+', '-': '-', '*': '*', '/': '/', '%': '%', '**': '^',
  '==': '=', '===': '=', '!=': '<>', '!==': '<>',
  '<': '<', '>': '>', '<=': '<=', '>=': '>=',
  '&&': 'AND', 'and': 'AND', '||': 'OR', 'or': 'OR',
};

const UNARY_SQL: Record<string, string> = { '-': '-', '+': '+', '!': 'NOT ', 'not': 'NOT ' };

/**
 * `??` is allowed but is not an infix operator in SQL: it compiles to `coalesce`.
 * It is listed here so the check and the compiler agree about what is accepted.
 */
const ALLOWED_BINARY = new Set([...Object.keys(BINARY_SQL), '??']);

/** The parameter namespace. `$params.move_threshold` is the only member access allowed. */
export const PARAMS_OBJECT = '$params';

/* ------------------------------------------------------------------ *
 * what a formula is allowed to mention
 * ------------------------------------------------------------------ */

export type ExprScope = {
  /** Column names of the step's input relation. */
  columns?: Iterable<string>;
  /** Declared parameter keys. */
  params?: Iterable<string>;
  /** Ids of earlier steps that produce a single value. */
  scalars?: Iterable<string>;
};

type Resolved = { columns: Set<string>; params: Set<string>; scalars: Set<string> };

const resolve = (s: ExprScope): Resolved => ({
  columns: new Set(s.columns ?? []),
  params: new Set(s.params ?? []),
  scalars: new Set(s.scalars ?? []),
});

/* ------------------------------------------------------------------ *
 * validation
 * ------------------------------------------------------------------ */

export type ExprProblem = { message: string; hint?: string };

/**
 * Check one formula. Returns every problem found, or an empty list.
 *
 * Scope checking is skipped for a set that was not supplied: the validator knows the
 * declared parameters long before it knows a relation's columns, and half a check is
 * better than none.
 */
export function checkExpression(expr: string, scope: ExprScope = {}): ExprProblem[] {
  configureJsep();
  const known = resolve(scope);
  const problems: ExprProblem[] = [];

  if (expr.trim() === '') {
    return [{ message: 'This formula could not be read: it is empty.', hint: 'Write a formula, for example `(close - open) / open`.' }];
  }

  let tree: jsep.Expression;
  try {
    tree = jsep(expr);
  } catch (e) {
    return [{
      message: `This formula could not be read: ${(e as Error).message}`,
      hint: 'Check for an unclosed bracket or a missing operator.',
    }];
  }

  const say = (message: string, hint?: string) => problems.push({ message, hint });

  const walk = (node: jsep.Expression): void => {
    switch (node.type) {
      case 'Literal':
        return;

      case 'Identifier': {
        const name = (node as unknown as { name: string }).name;
        if (known.columns.size === 0 && known.scalars.size === 0) return;  // nothing to check against
        if (known.columns.has(name) || known.scalars.has(name)) return;
        const pool = [...known.columns, ...known.scalars];
        say(
          `This formula uses "${name}", which is not a column of its data and not an earlier step.`,
          pool.length > 0 ? `Available: ${pool.slice(0, 12).join(', ')}${pool.length > 12 ? ', …' : ''}.` : undefined,
        );
        return;
      }

      case 'MemberExpression': {
        const m = node as unknown as { computed: boolean; object: jsep.Expression; property: jsep.Expression };
        const object = m.object as unknown as { type: string; name?: string };
        const property = m.property as unknown as { type: string; name?: string };
        const isParamRead =
          !m.computed && object.type === 'Identifier' && object.name === PARAMS_OBJECT && property.type === 'Identifier';
        if (!isParamRead) {
          say(
            'A formula cannot read a property of something.',
            `The only exception is a setting, written ${PARAMS_OBJECT}.name.`,
          );
          return;
        }
        const name = property.name!;
        if (known.params.size > 0 && !known.params.has(name)) {
          say(
            `This formula uses a setting called "${name}", which is not declared.`,
            `Declared settings: ${[...known.params].join(', ')}.`,
          );
        }
        return;
      }

      case 'UnaryExpression': {
        const u = node as unknown as { operator: string; argument: jsep.Expression };
        if (!(u.operator in UNARY_SQL)) {
          say(`The operator "${u.operator}" is not allowed in a formula.`, 'Use -, + or not.');
        }
        walk(u.argument);
        return;
      }

      case 'BinaryExpression':
      case 'LogicalExpression': {
        const b = node as unknown as { operator: string; left: jsep.Expression; right: jsep.Expression };
        if (!ALLOWED_BINARY.has(b.operator)) {
          say(`The operator "${b.operator}" is not allowed in a formula.`, `Allowed: ${[...ALLOWED_BINARY].join(' ')}.`);
        }
        walk(b.left);
        walk(b.right);
        return;
      }

      case 'ConditionalExpression': {
        const c = node as unknown as { test: jsep.Expression; consequent: jsep.Expression; alternate: jsep.Expression };
        walk(c.test); walk(c.consequent); walk(c.alternate);
        return;
      }

      case 'CallExpression': {
        const call = node as unknown as { callee: jsep.Expression; arguments: jsep.Expression[] };
        const callee = call.callee as unknown as { type: string; name?: string };
        if (callee.type !== 'Identifier') {
          say('Only a named function may be called in a formula.', `Allowed: ${Object.keys(FUNCTIONS).join(', ')}.`);
          return;
        }
        const name = callee.name!;
        if (!Object.hasOwn(FUNCTIONS, name)) {
          say(`There is no function called "${name}".`, `Allowed: ${Object.keys(FUNCTIONS).join(', ')}.`);
        } else {
          const { arity } = FUNCTIONS[name]!;
          const n = call.arguments.length;
          const ok = typeof arity === 'number' ? n === arity : n >= arity[0] && n <= arity[1];
          if (!ok) {
            const want = typeof arity === 'number' ? `${arity}` : `${arity[0]} to ${arity[1]}`;
            say(`"${name}" takes ${want} values, not ${n}.`);
          }
        }
        for (const a of call.arguments) walk(a);
        return;
      }

      case 'ThisExpression':
        say('A formula cannot use "this".');
        return;

      case 'ArrayExpression':
        say('A formula cannot contain a list.', 'Use a setting of the list kind instead, and a filter.');
        return;

      case 'Compound':
        say(
          'This formula looks like two expressions with nothing joining them.',
          'Join them with and, or, or an arithmetic operator.',
        );
        return;

      default:
        say(`"${node.type}" is not allowed in a formula.`);
        return;
    }
  };

  walk(tree);
  return problems;
}

/** The same check, reported as validation issues at a given location. */
export function validateExpressionAt(
  expr: string,
  path: (string | number)[],
  scope: ExprScope = {},
): ValidationIssue[] {
  return checkExpression(expr, scope).map((p) =>
    issue('E_BAD_EXPRESSION', path, p.message, p.hint ? { hint: p.hint } : {}),
  );
}

/* ------------------------------------------------------------------ *
 * compiling to SQL
 * ------------------------------------------------------------------ */

/** A double-quoted SQL identifier. A quote inside a name is doubled, as SQL requires. */
export function quoteIdentifier(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

export type CompiledExpr = { sql: string; bindings: unknown[] };

/**
 * Turn a checked formula into SQL.
 *
 * Every literal and every parameter value becomes a `?` placeholder with its value in
 * `bindings`, so no value from a document or from a person is ever pasted into SQL text.
 * Column names are quoted identifiers, and they were checked against the relation's real
 * columns first.
 */
export function compileExpression(
  expr: string,
  values: ReadonlyMap<string, unknown> = new Map(),
  scope: ExprScope = {},
): CompiledExpr {
  configureJsep();
  const problems = checkExpression(expr, scope);
  if (problems.length > 0) {
    throw new Error(`refusing to compile an invalid formula: ${problems[0]!.message}`);
  }

  const bindings: unknown[] = [];
  const bind = (value: unknown): string => { bindings.push(value); return '?'; };

  const sqlFor = (node: jsep.Expression): string => {
    switch (node.type) {
      case 'Literal':
        return bind((node as unknown as { value: unknown }).value);

      case 'Identifier':
        return quoteIdentifier((node as unknown as { name: string }).name);

      case 'MemberExpression': {
        const name = ((node as unknown as { property: { name: string } }).property).name;
        if (!values.has(name)) throw new Error(`no value supplied for the setting "${name}"`);
        return bind(values.get(name));
      }

      case 'UnaryExpression': {
        const u = node as unknown as { operator: string; argument: jsep.Expression };
        return `(${UNARY_SQL[u.operator]}${sqlFor(u.argument)})`;
      }

      case 'BinaryExpression':
      case 'LogicalExpression': {
        const b = node as unknown as { operator: string; left: jsep.Expression; right: jsep.Expression };
        if (b.operator === '??') return `coalesce(${sqlFor(b.left)}, ${sqlFor(b.right)})`;
        return `(${sqlFor(b.left)} ${BINARY_SQL[b.operator]} ${sqlFor(b.right)})`;
      }

      case 'ConditionalExpression': {
        const c = node as unknown as { test: jsep.Expression; consequent: jsep.Expression; alternate: jsep.Expression };
        return `(CASE WHEN ${sqlFor(c.test)} THEN ${sqlFor(c.consequent)} ELSE ${sqlFor(c.alternate)} END)`;
      }

      case 'CallExpression': {
        const call = node as unknown as { callee: { name: string }; arguments: jsep.Expression[] };
        return FUNCTIONS[call.callee.name]!.sql(call.arguments.map(sqlFor));
      }

      default:
        throw new Error(`cannot compile a ${node.type}`);
    }
  };

  return { sql: sqlFor(jsep(expr)), bindings };
}
