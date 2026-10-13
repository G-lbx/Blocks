import { DuckDBInstance, type DuckDBConnection, type DuckDBValue } from '@duckdb/node-api';

/**
 * One run gets one locked-down in-memory database.
 *
 * Everything an application could use to reach outside itself is turned off at creation
 * and then the configuration is locked, so nothing a document contains can turn it back
 * on. This is engine-enforced, not a rule we police: the probes in the test file read a
 * host file, write one, attach another database and install an extension, and all four
 * are refused by DuckDB itself.
 */

export type RunLimits = {
  /** Memory the run may use, in megabytes. */
  memoryMb: number;
  /** Threads the database may use. */
  threads: number;
  /** How long one statement may take before the connection is interrupted. */
  statementTimeoutMs: number;
  /** How long the whole run may take. */
  runTimeoutMs: number;
};

export const DEFAULT_LIMITS: RunLimits = {
  memoryMb: 512,
  threads: 2,
  statementTimeoutMs: 15_000,
  runTimeoutMs: 60_000,
};

/** A column of a result, with the type DuckDB reported. */
export type ResultColumn = { name: string; type: string };

export type QueryResult = {
  columns: ResultColumn[];
  rows: Record<string, unknown>[];
  durationMs: number;
};

export class RunTimeoutError extends Error {
  readonly code: string;
  readonly kind: 'statement' | 'run';

  constructor(kind: 'statement' | 'run', ms: number) {
    super(kind === 'statement'
      ? `A step took longer than ${ms} milliseconds and was stopped.`
      : `The run took longer than ${ms} milliseconds and was stopped.`);
    this.name = 'RunTimeoutError';
    this.kind = kind;
    this.code = kind === 'statement' ? 'E_STEP_TIMEOUT' : 'E_RUN_TIMEOUT';
  }
}

/**
 * DuckDB reports a BIGINT as a decimal string through the JSON reader, because it does not
 * fit a JavaScript number in general. A count of rows arriving on screen as the text "42"
 * is wrong, so an integer that really does fit is turned back into a number, and one that
 * does not is left as a string rather than silently losing digits.
 */
const INTEGER_TYPES = new Set([
  'TINYINT', 'SMALLINT', 'INTEGER', 'BIGINT', 'HUGEINT',
  'UTINYINT', 'USMALLINT', 'UINTEGER', 'UBIGINT', 'UHUGEINT',
]);

function coerce(value: unknown, type: string): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && INTEGER_TYPES.has(type)) {
    if (!/^-?\d+$/.test(value)) return value;
    const n = Number(value);
    return Number.isSafeInteger(n) ? n : value;
  }
  if (typeof value === 'string' && type.startsWith('DECIMAL')) {
    const n = Number(value);
    return Number.isFinite(n) ? n : value;
  }
  return value;
}

export class RunContext {
  private closed = false;
  private readonly startedAt = Date.now();

  private readonly instance: DuckDBInstance;
  private readonly connection: DuckDBConnection;
  readonly limits: RunLimits;

  // Written out rather than using constructor parameter properties: Node strips types
  // at runtime and refuses that syntax outright.
  private constructor(instance: DuckDBInstance, connection: DuckDBConnection, limits: RunLimits) {
    this.instance = instance;
    this.connection = connection;
    this.limits = limits;
  }

  static async create(limits: Partial<RunLimits> = {}): Promise<RunContext> {
    const l: RunLimits = { ...DEFAULT_LIMITS, ...limits };

    // Set at creation, not afterwards: several of these cannot be changed once the
    // database is running, which is exactly the property we want.
    const instance = await DuckDBInstance.create(':memory:', {
      enable_external_access: 'false',
      autoinstall_known_extensions: 'false',
      autoload_known_extensions: 'false',
      allow_unsigned_extensions: 'false',
      allow_community_extensions: 'false',
      memory_limit: `${l.memoryMb}MB`,
      threads: String(l.threads),
      // Last on purpose. After this nothing above can be changed, by us or by anything
      // a document contains.
      lock_configuration: 'true',
    });
    const connection = await instance.connect();
    return new RunContext(instance, connection, l);
  }

  /** Milliseconds left before the whole run is out of time. */
  get remainingMs(): number {
    return Math.max(0, this.limits.runTimeoutMs - (Date.now() - this.startedAt));
  }

  /** Throws if the run is already out of time. Called between steps. */
  checkDeadline(): void {
    if (this.remainingMs === 0) throw new RunTimeoutError('run', this.limits.runTimeoutMs);
  }

  /**
   * Run one statement.
   *
   * DuckDB has no statement timeout of its own, so the timer lives here and calls
   * `interrupt()` on the connection. The connection stays usable afterwards, which is
   * what lets a run report a failed step instead of the whole process dying.
   */
  async query(sql: string, bindings: readonly DuckDBValue[] = [], timeoutMs?: number): Promise<QueryResult> {
    if (this.closed) throw new Error('this run context is closed');
    this.checkDeadline();

    const budget = Math.min(timeoutMs ?? this.limits.statementTimeoutMs, this.remainingMs);
    const startedAt = Date.now();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; this.connection.interrupt(); }, budget);

    try {
      const result = bindings.length > 0
        ? await this.connection.run(sql, [...bindings])
        : await this.connection.run(sql);

      const columns: ResultColumn[] = result.columnNames().map((name, i) => ({
        name,
        type: String(result.columnTypes()[i]),
      }));
      // A result can be read only once, so this is the single reader.
      const raw = await result.getRowObjectsJson();
      const rows = raw.map((row) => {
        const out: Record<string, unknown> = {};
        for (const c of columns) out[c.name] = coerce((row as Record<string, unknown>)[c.name], c.type);
        return out;
      });
      return { columns, rows, durationMs: Date.now() - startedAt };
    } catch (e) {
      if (timedOut) {
        throw new RunTimeoutError(
          this.remainingMs === 0 ? 'run' : 'statement',
          this.remainingMs === 0 ? this.limits.runTimeoutMs : budget,
        );
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Stop whatever is running right now. */
  interrupt(): void {
    if (!this.closed) this.connection.interrupt();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try { this.connection.closeSync(); } catch { /* already gone */ }
    try { this.instance.closeSync(); } catch { /* already gone */ }
  }
}
