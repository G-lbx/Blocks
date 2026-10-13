import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkExpression, compileExpression, FUNCTIONS, quoteIdentifier } from '../src/compute/expr.ts';

const scope = {
  columns: ['close', 'open', 'pct_move', 'code', 'band', 'android', 'notional', 'close_or_open'],
  params: ['move_threshold', 'watchlist', 'top_n'],
  scalars: ['avg_px'],
};

const ok = (expr: string) => {
  const problems = checkExpression(expr, scope);
  assert.deepEqual(problems, [], `${expr} should be accepted, got: ${problems.map((p) => p.message).join(' | ')}`);
};
const no = (expr: string, expectInMessage?: string) => {
  const problems = checkExpression(expr, scope);
  assert.ok(problems.length > 0, `${expr} should be refused`);
  if (expectInMessage) {
    assert.ok(
      problems.some((p) => p.message.toLowerCase().includes(expectInMessage.toLowerCase())),
      `${expr}: expected a message mentioning "${expectInMessage}", got: ${problems.map((p) => p.message).join(' | ')}`,
    );
  }
};

test('the function list is exactly the published one', () => {
  assert.deepEqual(Object.keys(FUNCTIONS).sort(), [
    'abs', 'ceil', 'clamp', 'coalesce', 'contains', 'date_diff', 'exp', 'floor',
    'if_null', 'len', 'log', 'lower', 'max', 'min', 'pow', 'round', 'sqrt',
    'starts_with', 'upper',
  ].sort());
  assert.equal(Object.keys(FUNCTIONS).length, 19);
});

test('ordinary finance formulas are accepted', () => {
  ok('(close - open) / open');
  ok('abs(pct_move) >= $params.move_threshold');
  ok('pct_move > 3 and close > 10');
  ok('pct_move > 3 or close > 10');
  ok('not (close > open)');
  ok('close > open ? close : open');
  ok('round(close, 2)');
  ok('clamp(pct_move, -10, 10)');
  ok('min(close, open)');
  ok('max(close, open, pct_move)');
  ok('contains(code, "SH")');
  ok('starts_with(code, "60")');
  ok('coalesce(close, open)');
  ok('if_null(close, 0)');
  ok('date_diff(close, open)');
  ok('close > avg_px');
  ok('close ?? open');
  ok('pow(close, 2)');
  ok('close ** 2');
  ok('len(code) == 9');
});

test('a column whose name contains a word operator still works', () => {
  ok('band > 1');
  ok('android > 1');
  ok('notional > 1');
  ok('close_or_open > 1');
});

test('reaching outside the formula is refused, by name', () => {
  no('close.constructor', 'property');
  no('close["x"]', 'property');
  no('close.__proto__', 'property');
  no('obj.prop', 'property');
  no('this', 'this');
  no('[1, 2, 3]', 'list');
  no('f()()', 'named function');
  no('frobnicate(close)', 'no function called');
  no('new Date()');
  no('close & open');
  no('close | open');
});

test('wrong argument counts are refused with the right number', () => {
  no('abs(close, open)', 'takes 1');
  no('clamp(close)', 'takes 3');
  no('min(close)', 'takes 2 to 8');
});

test('unknown columns and unknown settings are named', () => {
  no('nosuchcol > 1', 'nosuchcol');
  no('$params.nope > 1', 'nope');
});

test('scope checks are skipped for a set that was not supplied', () => {
  // the validator knows the parameters long before it knows a relation's columns
  assert.deepEqual(checkExpression('anything_at_all > 1', { params: ['x'] }), []);
  assert.deepEqual(checkExpression('$params.x > 1', { params: ['x'] }), []);
  assert.ok(checkExpression('$params.y > 1', { params: ['x'] }).length > 0);
});

test('a formula that does not parse says so instead of throwing', () => {
  no('1 + (', 'could not be read');
  no('', 'could not be read');
  no(')(', 'could not be read');
});

// --- compiling to SQL ----------------------------------------------------

test('an identifier is quoted, and a quote inside a name is doubled', () => {
  assert.equal(quoteIdentifier('close'), '"close"');
  assert.equal(quoteIdentifier('we"ird'), '"we""ird"');
});

test('no literal and no setting value is ever pasted into the SQL text', () => {
  const values = new Map<string, unknown>([['move_threshold', 3.5]]);
  const { sql, bindings } = compileExpression('abs(pct_move) >= $params.move_threshold', values, scope);
  assert.equal(sql, '(abs("pct_move") >= ?)');
  assert.deepEqual(bindings, [3.5]);
  assert.ok(!sql.includes('3.5'), 'the value must be a placeholder, not text');
});

test('a hostile setting value cannot change the SQL', () => {
  const nasty = "'; DROP TABLE prices; --";
  const values = new Map<string, unknown>([['move_threshold', nasty]]);
  const { sql, bindings } = compileExpression('pct_move >= $params.move_threshold', values, scope);
  assert.equal(sql, '("pct_move" >= ?)');
  assert.deepEqual(bindings, [nasty]);
  assert.ok(!sql.includes('DROP'), 'the value must never reach the SQL text');
});

test('the shapes that need rewriting for SQL are rewritten', () => {
  const c = (e: string) => compileExpression(e, new Map(), scope).sql;
  assert.equal(c('min(close, open)'), 'least("close", "open")');       // SQL min is an aggregate
  assert.equal(c('max(close, open)'), 'greatest("close", "open")');
  assert.equal(c('ceil(close)'), 'ceiling("close")');
  assert.equal(c('log(close)'), 'ln("close")');
  assert.equal(c('pow(close, 2)'), 'power("close", ?)');
  assert.equal(c('len(code)'), 'length("code")');
  assert.equal(c('if_null(close, 0)'), 'coalesce("close", ?)');
  assert.equal(c('close ?? open'), 'coalesce("close", "open")');
  assert.equal(c('clamp(pct_move, -10, 10)'), 'least(greatest("pct_move", (-?)), ?)');
  assert.equal(c('contains(code, "SH")'), '(strpos("code", ?) > 0)');
  assert.equal(c('date_diff(close, open)'), "date_diff('day', \"open\", \"close\")");
});

test('operators and conditionals become SQL', () => {
  const c = (e: string) => compileExpression(e, new Map(), scope).sql;
  assert.equal(c('close > open and pct_move > 1'), '(("close" > "open") AND ("pct_move" > ?))');
  assert.equal(c('close > open or pct_move > 1'), '(("close" > "open") OR ("pct_move" > ?))');
  assert.equal(c('not (close > open)'), '(NOT ("close" > "open"))');
  assert.equal(c('close == open'), '("close" = "open")');
  assert.equal(c('close != open'), '("close" <> "open")');
  assert.equal(c('close > open ? 1 : 0'), '(CASE WHEN ("close" > "open") THEN ? ELSE ? END)');
});

test('compiling refuses an invalid formula instead of producing SQL', () => {
  assert.throws(() => compileExpression('close.constructor', new Map(), scope), /refusing to compile/);
  assert.throws(() => compileExpression('1 + (', new Map(), scope), /refusing to compile/);
});

test('compiling refuses when a setting has no value', () => {
  assert.throws(
    () => compileExpression('pct_move > $params.move_threshold', new Map(), scope),
    /no value supplied for the setting "move_threshold"/,
  );
});
