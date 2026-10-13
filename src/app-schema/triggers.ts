import { z } from 'zod';
import { Expr } from './fields.ts';

/** A five-field cron expression. The shape only; the field ranges are checked in the validator. */
const Cron = z
  .string()
  .regex(/^\s*\S+(\s+\S+){4}\s*$/, 'must be a five-field cron expression, for example `0 8 * * 1-5`');

export const TriggerSpec = z.discriminatedUnion('kind', [
  /** Always available, whatever else is declared. */
  z.strictObject({ kind: z.literal('manual') }),

  /** A clock. */
  z.strictObject({
    kind: z.literal('schedule'),
    cron: Cron,
    tz: z.string().min(1).max(64).default('Asia/Shanghai'),
  }),

  /**
   * Fires only on real trading days, at or near the opening or closing bell.
   * This is the finance-native capability a general automation tool cannot express:
   * it knows the exchange is shut for a public holiday.
   */
  z.strictObject({
    kind: z.literal('market'),
    at: z.enum(['open', 'close']),
    offsetMinutes: z.number().int().min(-240).max(240).default(0),
    calendar: z.literal('SSE').default('SSE'),
  }),

  /** Runs on a schedule, but raises a notification only when the condition holds. */
  z.strictObject({
    kind: z.literal('alert'),
    cron: Cron,
    tz: z.string().min(1).max(64).default('Asia/Shanghai'),
    condition: Expr,
  }),
]);
export type TriggerSpec = z.infer<typeof TriggerSpec>;
