import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer, type Server } from 'node:http';
import { once } from 'node:events';

import { analyzeTable } from '../src/data/analyze.ts';
import { registerUploadedFile } from '../src/data/upload-file.ts';
import { dataRoutes } from '../src/api/routes-data.ts';
import type { FieldSpec } from '../src/data/types.ts';

/**
 * Every row in this file is invented. Nothing here is real market data.
 */

function field(name: string, type: FieldSpec['type']): FieldSpec {
  return { name, label: name, type, nullable: true };
}

async function startServer(app: express.Express): Promise<{ server: Server; url: string }> {
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { server, url: `http://127.0.0.1:${port}` };
}

async function stopServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

// ---------------------------------------------------------------- analysis

test('analyzeTable reports overview, numeric stats, nulls and outliers', () => {
  const fields = [field('code', 'text'), field('price', 'number')];
  const rows = [
    ['000001', '10'],
    ['000002', '20'],
    ['000003', ''],
    ['000004', '30'],
  ];

  const analysis = analyzeTable(fields, rows);
  assert.equal(analysis.rowCount, 4);
  assert.equal(analysis.columnCount, 2);

  const code = analysis.columns.find((c) => c.name === 'code')!;
  assert.equal(code.type, 'text');
  assert.equal(code.nulls, 0);
  assert.equal(code.stats, undefined);

  const price = analysis.columns.find((c) => c.name === 'price')!;
  assert.equal(price.type, 'number');
  assert.equal(price.nulls, 1);
  assert.deepEqual(price.stats, { count: 3, min: 10, max: 30, mean: 20, sum: 60 });
  assert.equal(price.outliers, 0);
});

// ---------------------------------------------------------------- upload parsing

test('registerUploadedFile parses a CSV buffer into a registered dataset', () => {
  const buffer = Buffer.from('client_code,risk\n000001,3\n000002,5\n', 'utf-8');
  const sheets = registerUploadedFile(buffer, 'clients.csv', 'Clients');

  assert.equal(sheets.length, 1);
  const sheet = sheets[0]!;
  assert.equal(sheet.name, 'Sheet1');
  assert.equal(sheet.dataset.source, 'upload');
  assert.deepEqual(sheet.headers, ['client_code', 'risk']);
  assert.equal(sheet.analysis.rowCount, 2);
});

test('registerUploadedFile rejects an unsupported file type', () => {
  assert.throws(
    () => registerUploadedFile(Buffer.from('hello'), 'notes.txt', 'Notes'),
    /Unsupported file type/,
  );
});

// ---------------------------------------------------------------- HTTP upload

test('POST /api/data/upload registers and analyzes an uploaded CSV', async () => {
  const app = express();
  app.use(...dataRoutes);
  const { server, url } = await startServer(app);
  try {
    const csv = 'client_code,risk\n000001,3\n000002,5\n';
    const response = await fetch(`${url}/api/data/upload?filename=clients.csv&name=Clients`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: csv,
    });
    assert.equal(response.status, 201);
    const body = await response.json() as { sheets: { analysis: { rowCount: number } }[] };
    assert.equal(body.sheets.length, 1);
    assert.equal(body.sheets[0]!.analysis.rowCount, 2);
  } finally {
    await stopServer(server);
  }
});

test('POST /api/data/upload rejects a file with an unsupported extension', async () => {
  const app = express();
  app.use(...dataRoutes);
  const { server, url } = await startServer(app);
  try {
    const response = await fetch(`${url}/api/data/upload?filename=notes.txt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: 'hello',
    });
    assert.equal(response.status, 400);
    const body = await response.json() as { error: { code: string } };
    assert.equal(body.error.code, 'INVALID_FILE');
  } finally {
    await stopServer(server);
  }
});
