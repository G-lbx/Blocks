import { z } from 'zod';

/** Sort maps recursively, keeping arrays in their declared order. */
export function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, item]) => [key, sorted(item)]));
  }
  return value;
}

export const json = (value: unknown): string => JSON.stringify(sorted(value), null, 2) + '\n';
export const schema = (value: z.ZodType) => z.toJSONSchema(value, { target: 'draft-2020-12', io: 'input' });
export const fenced = (value: unknown): string => '```json\n' + json(value) + '```\n';
