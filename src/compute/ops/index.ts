/**
 * The operation registry: the one place that maps an operation name to its compiler.
 *
 * An operation named in a document but absent here is a precise error rather than a
 * silent no-op, which is what `OPERATIONS` being a plain lookup gives us.
 */

import type { OpCompiler } from './contract.ts';
import { compileFilter } from './filter.ts';
import { compileDerive } from './derive.ts';
import { compileJoin } from './join.ts';
import { compileAggregate } from './aggregate.ts';
import { compileSortLimit } from './sort_limit.ts';

export * from './contract.ts';

/** The operations that are implemented. The other thirteen are not here yet. */
export const OPERATIONS: Record<string, OpCompiler<never>> = {
  filter: compileFilter as OpCompiler<never>,
  derive: compileDerive as OpCompiler<never>,
  join: compileJoin as OpCompiler<never>,
  aggregate: compileAggregate as OpCompiler<never>,
  sort_limit: compileSortLimit as OpCompiler<never>,
};

export const IMPLEMENTED_OPERATIONS = Object.keys(OPERATIONS).sort();
