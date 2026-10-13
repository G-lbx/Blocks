import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { loadStorageConfig } from './config.ts';

let connection: DatabaseSync | undefined;

const publicErrors = new Set([
  'BLOCKS_DB_PATH must be a non-empty file path.',
  'Application not found.',
  'Application not found for this profile.',
  'The storage database contains an invalid record.',
  'The storage database version is not supported.',
  'The storage database schema is not supported.',
  'The file is not an initialized Blocks storage database.',
  'The file is not a Blocks storage database.',
  'The storage database is busy. The operation was not saved.',
  'Unable to access the storage database. Check its path, permissions and integrity.',
]);

const schema = `
  CREATE TABLE apps (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    profile TEXT NOT NULL,
    record TEXT NOT NULL CHECK (json_valid(record) AND json_type(record) = 'object'),
    UNIQUE (id, profile)
  ) STRICT;
  CREATE INDEX apps_profile ON apps (profile, sequence);
  CREATE TABLE runs (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    app_id TEXT NOT NULL REFERENCES apps (id) ON DELETE CASCADE,
    started_at TEXT NOT NULL,
    record TEXT NOT NULL CHECK (json_valid(record) AND json_type(record) = 'object')
  ) STRICT;
  CREATE INDEX runs_history ON runs (app_id, started_at DESC, sequence);
  CREATE TABLE states (
    app_id TEXT NOT NULL,
    profile TEXT NOT NULL,
    record TEXT NOT NULL CHECK (json_valid(record) AND json_type(record) = 'object'),
    PRIMARY KEY (app_id, profile),
    FOREIGN KEY (app_id, profile) REFERENCES apps (id, profile) ON DELETE CASCADE
  ) STRICT;
  PRAGMA application_id = 0x424c4b53;
  PRAGMA user_version = 1;
`;

function storageError(error: unknown): Error {
  if (error && typeof error === 'object' && 'errcode' in error
    && typeof error.errcode === 'number' && [5, 6].includes(error.errcode & 0xff)) {
    return new Error('The storage database is busy. The operation was not saved.');
  }
  if (error instanceof Error && publicErrors.has(error.message)) return error;
  return new Error('Unable to access the storage database. Check its path, permissions and integrity.');
}

export function storageOperation<T>(action: (database: DatabaseSync) => T): T {
  try {
    return action(getDatabase());
  } catch (error) {
    throw storageError(error);
  }
}

function initialize(database: DatabaseSync): void {
  database.exec('BEGIN IMMEDIATE');
  try {
    const version = database.prepare('PRAGMA user_version').get()?.user_version;
    const applicationId = database.prepare('PRAGMA application_id').get()?.application_id;
    if (version !== 0 && version !== 1) {
      throw new Error('The storage database version is not supported.');
    }
    if (version === 0) {
      const existing = database.prepare("SELECT name FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'").get();
      if (existing || applicationId !== 0) throw new Error('The file is not an initialized Blocks storage database.');
      database.exec(schema);
    } else {
      if (applicationId !== 0x424c4b53) throw new Error('The file is not a Blocks storage database.');
      const tables = database.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name IN ('apps', 'runs', 'states')").all();
      if (tables.length !== 3) throw new Error('The storage database schema is not supported.');
      database.prepare('SELECT sequence, id, profile, record FROM apps LIMIT 0').all();
      database.prepare('SELECT sequence, id, app_id, started_at, record FROM runs LIMIT 0').all();
      database.prepare('SELECT app_id, profile, record FROM states LIMIT 0').all();
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

function getDatabase(): DatabaseSync {
  if (connection) return connection;
  let candidate: DatabaseSync | undefined;
  try {
    const config = loadStorageConfig();
    mkdirSync(dirname(config.path), { recursive: true });
    candidate = new DatabaseSync(config.path, {
      timeout: 0,
      enableForeignKeyConstraints: true,
      enableDoubleQuotedStringLiterals: false,
      allowExtension: false,
    });
    initialize(candidate);
    connection = candidate;
    return connection;
  } catch (error) {
    if (candidate?.isOpen) candidate.close();
    throw storageError(error);
  }
}

export function storageTransaction<T>(database: DatabaseSync, action: () => T): T {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

export function closeStorage(): void {
  if (!connection) return;
  connection.close();
  connection = undefined;
}
