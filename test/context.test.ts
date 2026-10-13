import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RunContext, RunTimeoutError } from '../src/compute/context.ts';

test('an ordinary query works and types come back', async () => {
  const ctx = await RunContext.create();
  try {
    const r = await ctx.query("SELECT 1 AS a, 'x' AS b, DATE '2026-10-13' AS c");
    assert.deepEqual(r.columns.map((c) => c.name), ['a', 'b', 'c']);
    assert.deepEqual(r.columns.map((c) => c.type), ['INTEGER', 'VARCHAR', 'DATE']);
    assert.deepEqual(r.rows, [{ a: 1, b: 'x', c: '2026-10-13' }]);
  } finally { ctx.close(); }
});

test('a whole number comes back as a number, not as text', async () => {
  const ctx = await RunContext.create();
  try {
    const r = await ctx.query('SELECT count(*) AS n FROM range(42)');
    assert.deepEqual(r.rows, [{ n: 42 }], 'a count must be a number so the screen can format it');
    assert.equal(typeof r.rows[0]!.n, 'number');

    // a value too large for a JavaScript number keeps all its digits as text
    const big = await ctx.query('SELECT 123456789012345678901234567890::HUGEINT AS h');
    assert.equal(big.rows[0]!.h, '123456789012345678901234567890');
  } finally { ctx.close(); }
});

test('a bound value is a value, never SQL', async () => {
  const ctx = await RunContext.create();
  try {
    const nasty = "'; DROP TABLE nothing; --";
    const r = await ctx.query('SELECT ? AS given', [nasty]);
    assert.deepEqual(r.rows, [{ given: nasty }]);
  } finally { ctx.close(); }
});

// --- isolation, by construction ------------------------------------------

test('a run cannot reach the host file system or the network', async () => {
  const ctx = await RunContext.create();
  try {
    const refused: [string, string][] = [
      ['read a host file', "SELECT * FROM read_csv('/etc/passwd')"],
      ['read a host file as text', "SELECT * FROM read_text('/etc/hosts')"],
      ['write a host file', "COPY (SELECT 1 AS a) TO '/tmp/blocks-escape-test.csv'"],
      ['attach another database', "ATTACH '/tmp/other.duckdb' AS other"],
      ['install an extension', 'INSTALL httpfs'],
      ['load an extension', 'LOAD httpfs'],
      ['read over http', "SELECT * FROM read_csv('https://example.invalid/x.csv')"],
      ['read a directory', "SELECT * FROM glob('/etc/*')"],
    ];
    for (const [what, sql] of refused) {
      await assert.rejects(() => ctx.query(sql), (e: Error) => {
        assert.ok(/Permission Error|not allowed|disabled|Catalog Error|Parser Error|IO Error/.test(e.message),
          `${what}: refused for the wrong reason -> ${e.message}`);
        return true;
      }, `${what} must be refused`);
    }
  } finally { ctx.close(); }
});

test('the configuration cannot be unlocked from inside a query', async () => {
  const ctx = await RunContext.create();
  try {
    for (const sql of [
      'SET enable_external_access=true',
      "SET memory_limit='8GB'",
      'SET autoload_known_extensions=true',
      'SET lock_configuration=false',
    ]) {
      await assert.rejects(() => ctx.query(sql), `${sql} must be refused`);
    }
    // and the database still works afterwards
    assert.deepEqual((await ctx.query('SELECT 1 AS a')).rows, [{ a: 1 }]);
  } finally { ctx.close(); }
});

// --- stopping a runaway query --------------------------------------------

test('a runaway query is stopped, and the connection still works afterwards', async () => {
  const ctx = await RunContext.create({ statementTimeoutMs: 1000 });
  try {
    const startedAt = Date.now();
    await assert.rejects(
      () => ctx.query('SELECT count(*) FROM range(1000000000000) t1, range(1000000) t2'),
      (e: Error) => {
        assert.ok(e instanceof RunTimeoutError, `expected a timeout, got ${e.name}: ${e.message}`);
        assert.equal((e as RunTimeoutError).code, 'E_STEP_TIMEOUT');
        return true;
      },
    );
    const took = Date.now() - startedAt;
    assert.ok(took < 6000, `should have been stopped near the 1 second budget, took ${took} ms`);

    // the point of interrupting rather than killing: the run can report the failure
    assert.deepEqual((await ctx.query('SELECT 1 AS a')).rows, [{ a: 1 }],
      'the connection must still be usable, so a failed step can be reported');
  } finally { ctx.close(); }
});

test('the whole-run deadline is separate from one statement', async () => {
  const ctx = await RunContext.create({ runTimeoutMs: 1, statementTimeoutMs: 10_000 });
  try {
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(ctx.remainingMs, 0);
    assert.throws(() => ctx.checkDeadline(), (e: Error) => {
      assert.ok(e instanceof RunTimeoutError);
      assert.equal((e as RunTimeoutError).code, 'E_RUN_TIMEOUT');
      return true;
    });
    await assert.rejects(() => ctx.query('SELECT 1'), RunTimeoutError);
  } finally { ctx.close(); }
});

test('closing twice is harmless, and a closed context refuses work', async () => {
  const ctx = await RunContext.create();
  ctx.close();
  ctx.close();
  await assert.rejects(() => ctx.query('SELECT 1'), /closed/);
});

test('two runs do not share anything', async () => {
  const a = await RunContext.create();
  const b = await RunContext.create();
  try {
    await a.query('CREATE TABLE only_in_a (x INTEGER)');
    assert.deepEqual((await a.query('SELECT count(*) AS n FROM only_in_a')).rows, [{ n: 0 }]);
    await assert.rejects(() => b.query('SELECT * FROM only_in_a'), /only_in_a|Catalog Error/);
  } finally { a.close(); b.close(); }
});
