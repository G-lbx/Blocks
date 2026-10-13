import { z } from 'zod';
import { FieldType, Identifier, IsoDate, ParamValue } from './fields.ts';

/**
 * One of the application's settings. A control on screen names one of these by key.
 * Parameters are inputs to the application, never part of its structure: changing one
 * and pressing Run regenerates nothing.
 */
export const ParamDecl = z
  .strictObject({
    key: Identifier,
    label: z.string().min(1).max(80),
    type: FieldType,
    /** `true` turns a text parameter into a list, which is how a watchlist is held. */
    list: z.boolean().optional(),
    /** Only a JSON scalar, or a list of strings. See ParamValue: this is a deliberate limit. */
    default: ParamValue.optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    unit: z.string().min(1).max(16).optional(),
    /** Present makes this a fixed-choice parameter, shown as a dropdown. */
    options: z
      .array(z.strictObject({ value: z.string().min(1).max(200), label: z.string().min(1).max(200) }))
      .min(1)
      .max(100)
      .optional(),
  })
  .superRefine((p, ctx) => {
    const err = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });

    if (p.min !== undefined && p.max !== undefined && p.min > p.max) {
      err('min must not be greater than max', ['min']);
    }
    if (p.options !== undefined && p.type !== 'text') {
      err('options are only allowed on a text parameter', ['options']);
    }
    if (p.list === true && p.type !== 'text') {
      err('list is only allowed on a text parameter', ['list']);
    }
    if ((p.min !== undefined || p.max !== undefined || p.step !== undefined) && p.type !== 'number') {
      err('min, max and step are only allowed on a number parameter', ['min']);
    }
    if (p.options !== undefined && p.list === true) {
      err('a parameter cannot be both a fixed-choice list and a free list', ['options']);
    }
    if (p.options !== undefined) {
      const seen = new Set<string>();
      for (const [i, o] of p.options.entries()) {
        if (seen.has(o.value)) err(`duplicate option value "${o.value}"`, ['options', i, 'value']);
        seen.add(o.value);
      }
    }

    // --- the default must actually be usable as this parameter's value ---
    if (p.default === undefined) return;
    const d = p.default;
    const isList = p.list === true;

    if (isList) {
      if (!Array.isArray(d)) {
        err('a list parameter needs a list of text values as its default', ['default']);
        return;
      }
    } else if (Array.isArray(d)) {
      err('only a list parameter may have a list as its default', ['default']);
      return;
    } else {
      const expected =
        p.type === 'number' ? 'number' : p.type === 'boolean' ? 'boolean' : 'string';
      if (typeof d !== expected) {
        err(`the default must be a ${expected} to match type "${p.type}"`, ['default']);
        return;
      }
      if (p.type === 'date' && !IsoDate.safeParse(d).success) {
        err('a date default must be written as YYYY-MM-DD', ['default']);
      }
      if (p.type === 'number' && typeof d === 'number') {
        if (p.min !== undefined && d < p.min) err(`the default ${d} is below min ${p.min}`, ['default']);
        if (p.max !== undefined && d > p.max) err(`the default ${d} is above max ${p.max}`, ['default']);
      }
      if (p.options !== undefined && typeof d === 'string') {
        if (!p.options.some((o) => o.value === d)) {
          err('the default must be one of the option values', ['default']);
        }
      }
    }
  });
export type ParamDecl = z.infer<typeof ParamDecl>;
