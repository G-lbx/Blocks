import { z } from 'zod';
import { ColumnName, Expr, FieldType, Identifier } from './fields.ts';
import { OperationParams, type OperationName } from './operations.ts';

/**
 * One calculation step. Its `id` is also the name of the relation it produces,
 * in the one flat namespace shared with data-requirement keys.
 *
 * `key: true` marks a step as worth showing in the Inspect panel. The panel also
 * shows any step whose output the screen reads, which needs no cooperation from
 * the generating model — that is what guarantees a non-empty panel for an
 * application a stranger wrote.
 */
const base = {
  id: Identifier,
  title: z.string().min(1).max(120).optional(),
  key: z.boolean().optional(),
};

/** Every named operation except `ai`, which has its own step kind below. */
const NamedOperation = z.discriminatedUnion(
  'op',
  (Object.keys(OperationParams) as OperationName[])
    .filter((name) => name !== 'ai')
    .map((name) =>
      z.strictObject({
        ...base,
        kind: z.literal('operation'),
        op: z.literal(name),
        input: Identifier,
        params: OperationParams[name],
      }),
    ) as unknown as [z.ZodObject, z.ZodObject, ...z.ZodObject[]],
);

/** A raw SQL step. Checked by DuckDB's own parser at validation time, not by string matching. */
const SqlStep = z.strictObject({
  ...base,
  kind: z.literal('sql'),
  /** Declared inputs. Rule 4 of the allow-list also derives these from the parse tree. */
  input: z.array(Identifier).max(8).optional(),
  sql: z.string().min(1).max(20000),
});

/** A one-line formula producing a single value, which later steps may use in expressions. */
const ExpressionStep = z.strictObject({
  ...base,
  kind: z.literal('expression'),
  input: Identifier.optional(),
  expr: Expr,
});

/** The AI working as one step of the running application. Spec section 10. */
const AiStep = z.strictObject({
  ...base,
  kind: z.literal('ai'),
  input: Identifier,
  params: OperationParams.ai,
});

/**
 * The escape hatch: JavaScript in a QuickJS WebAssembly sandbox.
 * It exists for work that is a different shape — logic where each step depends on
 * the one before it, and bookkeeping carried from one run to the next.
 */
const CodeStep = z.strictObject({
  ...base,
  kind: z.literal('code'),
  input: z.array(Identifier).min(1).max(3),
  output: z.strictObject({
    columns: z.array(z.strictObject({ name: ColumnName, type: FieldType })).min(1).max(64),
  }),
  /** `true` gives the body a `state` object carried from the previous successful run. 64 KB cap. */
  carry_state: z.boolean().default(false),
  body: z.string().min(1).max(40000),
});

export const ComputeStep = z.union([NamedOperation, SqlStep, ExpressionStep, AiStep, CodeStep]);
export type ComputeStep = z.infer<typeof ComputeStep>;

export const STEP_KINDS = ['operation', 'sql', 'expression', 'ai', 'code'] as const;
