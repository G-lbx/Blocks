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

/**
 * Every named operation except `ai`, which has its own step kind below.
 *
 * Exported per operation as well as as a union. A union error reports the failures of
 * every branch at once -- a step with a valid `kind` but one bad parameter would come
 * back also claiming it should have been SQL. The validator routes a step to its exact
 * branch by `kind` and `op` first, so the repair cycle is fed only the real problem.
 */
const operationStep = <N extends Exclude<OperationName, 'ai'>>(name: N) =>
  z.strictObject({
    ...base,
    kind: z.literal('operation'),
    op: z.literal(name as Exclude<OperationName, 'ai'>),
    input: Identifier,
    params: OperationParams[name] as z.ZodType,
  });

type OperationStepSchema = ReturnType<typeof operationStep>;

const OPERATION_LIST: OperationStepSchema[] = (Object.keys(OperationParams) as OperationName[])
  .filter((name): name is Exclude<OperationName, 'ai'> => name !== 'ai')
  .map((name) => operationStep(name));

export const OPERATION_STEP: Record<string, OperationStepSchema> = Object.fromEntries(
  OPERATION_LIST.map((schema, i) => [
    (Object.keys(OperationParams) as OperationName[]).filter((n) => n !== 'ai')[i]!,
    schema,
  ]),
);

const NamedOperation = z.discriminatedUnion(
  'op',
  OPERATION_LIST as [OperationStepSchema, ...OperationStepSchema[]],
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

/** The schema for one step kind, so the validator can report against exactly one branch. */
export const STEP_SCHEMA = {
  operation: NamedOperation,
  sql: SqlStep,
  expression: ExpressionStep,
  ai: AiStep,
  code: CodeStep,
} as const;

export const STEP_KINDS = ['operation', 'sql', 'expression', 'ai', 'code'] as const;
export type StepKind = (typeof STEP_KINDS)[number];
