import type { z } from 'zod';
import type { OperationParams } from '../../app-schema/operations.ts';
import { checkedColumn, OpCompileError, SqlBuilder, type OpCompiler } from './contract.ts';

export const compileJoin: OpCompiler<z.infer<typeof OperationParams.join>> = (params, input) => {
  const left = input.inputs[0];
  const right = params.right;
  if (left === undefined || input.inputs.length !== 2 || input.inputs[1] !== right) {
    throw new OpCompileError('Join requires two inputs with right as the second input');
  }
  if (params.on.length === 0) throw new OpCompileError('Join requires at least one column pair');
  if (params.how !== 'asof' && params.direction !== undefined) {
    throw new OpCompileError('direction only applies to an ASOF join');
  }
  const joins = { inner: 'INNER JOIN', left: 'LEFT JOIN', asof: 'ASOF LEFT JOIN' } as const;
  const join = joins[params.how];
  if (!join) throw new OpCompileError('Unsupported join kind');
  if (params.how === 'asof' && params.asof_on === undefined) {
    throw new OpCompileError('ASOF join requires asof_on');
  }
  if (params.how === 'asof' && params.direction === 'nearest') {
    throw new OpCompileError('Nearest ASOF matching cannot be compiled', 'Use backward or forward matching');
  }
  const builder = new SqlBuilder().keyword('SELECT * FROM').column(left).keyword('AS l')
    .keyword(join).column(right).keyword('AS r ON');
  builder.list(params.on, 'AND', ([l, r], b) => {
    b.keyword('l.').column(checkedColumn(left, l, input)).keyword('=')
      .keyword('r.').column(checkedColumn(right, r, input));
  });
  if (params.how === 'asof' && params.asof_on) {
    const [l, r] = params.asof_on;
    builder.keyword('AND l.').column(checkedColumn(left, l, input))
      .keyword(params.direction === 'forward' ? '<=' : '>=')
      .keyword('r.').column(checkedColumn(right, r, input));
  }
  return builder.build();
};
