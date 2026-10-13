import { z } from 'zod';
import { ColumnName, FieldType, Identifier, noAddress } from './fields.ts';

/**
 * A filter on a data requirement.
 *
 * `param` names a declared parameter. There is deliberately no field that can hold a
 * literal value: that single rule is what keeps the person's own list of companies out
 * of the application document, and out of every export.
 */
export const RequirementFilter = z.strictObject({
  field: ColumnName,
  op: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in', 'contains']),
  param: Identifier,
});
export type RequirementFilter = z.infer<typeof RequirementFilter>;

/** How far back to read. Resolved against the trading calendar, not the wall clock. */
export const RequirementWindow = z.strictObject({
  field: ColumnName,
  lookbackDays: z.number().int().positive().max(3650),
});
export type RequirementWindow = z.infer<typeof RequirementWindow>;

/**
 * What an application says it needs. Holds NO data, no dataset id, no file path,
 * no credential and no URL. There is no field in this schema that could hold one.
 */
export const DataRequirement = z.strictObject({
  key: Identifier,
  purpose: noAddress(z.string().min(1).max(200)).optional(),
  grain: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'snapshot']).optional(),
  /** A hint only. Never a binding: the person or the resolver decides what it binds to. */
  datasetHint: noAddress(z.string().min(1).max(100)).optional(),
  fields: z
    .array(
      z.strictObject({
        name: ColumnName,
        type: FieldType,
        required: z.boolean(),
        /** Join vocabulary, e.g. `security_code`, `trade_date`. Makes mapping mostly automatic. */
        semantic: noAddress(z.string().min(1).max(40)).optional(),
      }),
    )
    .min(1)
    .max(100),
  window: RequirementWindow.optional(),
  filters: z.array(RequirementFilter).max(20).optional(),
});
export type DataRequirement = z.infer<typeof DataRequirement>;
