import { z } from 'zod';
import { boundedRecord, ColumnName, Expr, Identifier, intOrParam, IsoDate } from './fields.ts';

/** Summary functions available to `aggregate` and `resample`. */
export const AggFn = z.enum([
  'sum', 'mean', 'median', 'min', 'max',
  'count', 'count_distinct', 'stddev', 'var', 'quantile',
]);

const Metric = z
  .strictObject({
    fn: AggFn,
    of: ColumnName.optional(),          // omitted only for `count`
    as: ColumnName,
    p: z.number().min(0).max(1).optional(), // the quantile, 0..1
  })
  .refine((m) => m.fn === 'count' || m.of !== undefined, {
    error: 'of is required for every function except count',
    path: ['of'],
  })
  .refine((m) => m.fn !== 'quantile' || m.p !== undefined, {
    error: 'p is required for quantile, between 0 and 1',
    path: ['p'],
  });

const OrderBy = z.array(z.strictObject({ col: ColumnName, dir: z.enum(['asc', 'desc']) })).min(1).max(8);

/**
 * The 18 calculation operations, each with its own parameter shape.
 * Every one of them is required: see STATE.md, decision of 2026-10-13.
 *
 * The map is the single source of truth. `spec:build` turns it into
 * `operations.json`, so the published specification cannot drift from the code.
 */
export const OperationParams = {
  /** 1. keep only the rows that match a condition */
  filter: z.strictObject({ where: Expr }),

  /** 2. add calculated columns */
  derive: z.strictObject({
    columns: boundedRecord(ColumnName, Expr, 64, 'derived columns'),
  }),

  /** 3. put two tables side by side on a matching key */
  join: z
    .strictObject({
      right: Identifier,
      on: z.array(z.tuple([ColumnName, ColumnName])).min(1).max(8),
      how: z.enum(['inner', 'left', 'asof']),
      asof_on: z.tuple([ColumnName, ColumnName]).optional(),
      direction: z.enum(['backward', 'forward', 'nearest']).optional(),
    })
    .refine((p) => p.how !== 'asof' || p.asof_on !== undefined, {
      error: 'asof_on is required when how is asof',
      path: ['asof_on'],
    })
    .refine((p) => p.how === 'asof' || p.direction === undefined, {
      error: 'direction only applies when how is asof',
      path: ['direction'],
    }),

  /** 4. group rows and summarise each group */
  aggregate: z.strictObject({
    by: z.array(ColumnName).max(8),
    metrics: z.array(Metric).min(1).max(32),
  }),

  /** 5. sort, then take the top N */
  sort_limit: z.strictObject({
    by: OrderBy,
    limit: intOrParam(1, 200000).optional(),
    offset: intOrParam(0, 200000).optional(),
  }),

  /** 6. a running or rolling calculation, e.g. a 5-day average price */
  window: z.strictObject({
    fn: z.enum(['sum', 'mean', 'min', 'max', 'count', 'stddev', 'first', 'last']),
    of: ColumnName,
    partition_by: z.array(ColumnName).max(4).optional(),
    order_by: OrderBy,
    frame: z.strictObject({
      kind: z.enum(['rows', 'range']),
      preceding: intOrParam(0, 100000),
      following: intOrParam(0, 100000),
    }),
    as: ColumnName,
  }),

  /** 7. compare a row with an earlier one — growth, momentum */
  lag_change: z.strictObject({
    of: ColumnName,
    periods: intOrParam(1, 10000),
    mode: z.enum(['diff', 'pct', 'log']),
    partition_by: z.array(ColumnName).max(4).optional(),
    order_by: OrderBy,
    as: ColumnName,
  }),

  /** 8. position each row in an order */
  rank: z.strictObject({
    by: ColumnName,
    direction: z.enum(['asc', 'desc']),
    within: z.array(ColumnName).max(4).optional(),
    method: z.enum(['rank', 'dense', 'row_number', 'percentile']),
    as: ColumnName,
  }),

  /** 9. how unusual a value is, in standard deviations from the average */
  zscore: z
    .strictObject({
      of: ColumnName,
      within: z.array(ColumnName).max(4).optional(),
      window: intOrParam(2, 100000).optional(),
      /** Which rows count as "earlier". A rolling window means nothing without it. */
      order_by: OrderBy.optional(),
      as: ColumnName,
    })
    .refine((p) => p.window === undefined || p.order_by !== undefined, {
      error: 'order_by is required when window is set',
      path: ['order_by'],
    }),

  /** 10. roll daily rows up to weeks, months, quarters or years */
  resample: z.strictObject({
    date_col: ColumnName,
    /** Keep each company apart; without it forty companies are added together. */
    by: z.array(ColumnName).max(4).optional(),
    to: z.enum(['week', 'month', 'quarter', 'year']),
    metrics: z.array(Metric).min(1).max(32),
  }),

  /** 11. turn rows into columns, one column per category */
  pivot: z.strictObject({
    index: z.array(ColumnName).min(1).max(4),
    on: ColumnName,
    values: ColumnName,
    agg: AggFn,
  }),

  /** 12. the standard summary of each column */
  describe: z.strictObject({ columns: z.array(ColumnName).max(64).optional() }),

  /** 13. how strongly two columns move together, between -1 and 1 */
  correlate: z.strictObject({
    columns: z.array(ColumnName).min(2).max(32),
    method: z.enum(['pearson', 'spearman']),
    min_periods: z.number().int().min(2).max(100000).optional(),
  }),

  /** 14. fit a straight line and report its slope, intercept and fit quality */
  regress: z.strictObject({
    y: ColumnName,
    x: z.array(ColumnName).min(1).max(16),
    by: z.array(ColumnName).max(4).optional(),
  }),

  /**
   * 15. correct historical prices for share splits and dividends.
   * `factor_table` is a relation name: the adjustment factors must be bound as a
   * data requirement like anything else. There is no local table any more.
   */
  adjust_price: z.strictObject({
    price_cols: z.array(ColumnName).min(1).max(8),
    factor_table: Identifier,
    /** [price column, factor column] naming the security, e.g. ['code', 'ts_code']. */
    key: z.tuple([ColumnName, ColumnName]),
    /** [price column, factor column] naming the trading day. */
    date: z.tuple([ColumnName, ColumnName]),
    /** The column of `factor_table` holding the cumulative adjustment factor. */
    factor_col: ColumnName,
    mode: z.enum(['forward', 'backward']),
    base_date: IsoDate.optional(),
  }),

  /** 16. the annual return that makes a series of cash payments break even */
  irr: z.strictObject({
    amount_col: ColumnName,
    date_col: ColumnName,
    guess: z.number().optional(),
    max_iter: z.number().int().min(1).max(100).default(100),
  }),

  /** 17. evaluate a named market measure from the platform's supported list */
  factor: z.strictObject({
    factor: z.string().min(1).max(60),
    universe: Identifier.optional(),
    as_of: IsoDate.optional(),
  }),

  /** 18. ask the configured AI model about the rows. See spec section 10. */
  ai: z.strictObject({
    mode: z.enum(['whole', 'per_row']),
    instructions: z.string().min(1).max(4000),
    max_rows: intOrParam(1, 200).default(50),
    max_input_chars: z.number().int().min(100).max(60000).default(20000),
    output: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('text') }),
      z.strictObject({ kind: z.literal('enum'), values: z.array(z.string().min(1)).min(2).max(32) }),
      z.strictObject({
        kind: z.literal('object'),
        fields: boundedRecord(ColumnName, z.enum(['string', 'number', 'boolean']), 32, 'output fields'),
      }),
    ]),
    on_error: z.enum(['null', 'fail']).default('null'),
  }),
} as const;

export const OperationName = z.enum(
  Object.keys(OperationParams) as [keyof typeof OperationParams, ...(keyof typeof OperationParams)[]],
);
export type OperationName = z.infer<typeof OperationName>;

/** How many relations each operation consumes, and what it produces. */
export const OPERATION_SHAPE: Record<OperationName, { inputs: 1 | 2; output: 'table' | 'scalar' | 'object' }> = {
  filter: { inputs: 1, output: 'table' },
  derive: { inputs: 1, output: 'table' },
  join: { inputs: 2, output: 'table' },
  aggregate: { inputs: 1, output: 'table' },
  sort_limit: { inputs: 1, output: 'table' },
  window: { inputs: 1, output: 'table' },
  lag_change: { inputs: 1, output: 'table' },
  rank: { inputs: 1, output: 'table' },
  zscore: { inputs: 1, output: 'table' },
  resample: { inputs: 1, output: 'table' },
  pivot: { inputs: 1, output: 'table' },
  describe: { inputs: 1, output: 'table' },
  correlate: { inputs: 1, output: 'table' },
  regress: { inputs: 1, output: 'table' },
  adjust_price: { inputs: 1, output: 'table' },
  irr: { inputs: 1, output: 'scalar' },
  factor: { inputs: 1, output: 'table' },
  ai: { inputs: 1, output: 'table' },
};

export const OPERATION_COUNT = Object.keys(OperationParams).length;
