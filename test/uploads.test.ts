import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { execFileSync } from 'node:child_process';
import express from 'express';
import { uploadRouter } from '../src/api/routes-uploads.ts';
import { findDataset, getUploadRows, listAllDatasets, resetUploadsForTests } from '../src/data/catalogue.ts';
import { listUploads, loadUploads } from '../src/data/upload-store.ts';
import { fetchSlicesFor } from '../src/compute/slices.ts';
import type { Dataset } from '../src/data/types.ts';
import type { AppDocument } from '../src/app-schema/index.ts';

const rows = [
  ['2026-01-01', 'MADEUP_A', '12.5'],
  ['2026-01-02', 'MADEUP_B', '15'],
  ['2026-01-03', 'MADEUP_C', '9'],
];
const csv = ['date,code,price', ...rows.map((row) => row.join(','))].join('\n');
type UploadResponse = { blankCounts: number[]; dataset: Dataset; preview: { columns: string[]; rows: string[][] } };

test('uploads API, profile listing and restart persistence using invented data', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'blocks-uploads-test-'));
  const previousPath = process.env.BLOCKS_DB_PATH;
  process.env.BLOCKS_DB_PATH = join(directory, 'blocks.sqlite');
  resetUploadsForTests();
  const app = express();
  app.use(uploadRouter);
  const base = 'http://127.0.0.1';
  // Dispatch real HTTP streams through Express without opening a listening socket.
  function request(url: string, body?: string | Uint8Array, origin?: string): Promise<Response> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      const socket = new Socket();
      socket._write = (chunk, _encoding, callback) => { chunks.push(Buffer.from(chunk)); callback(); };
      socket._writev = (pending, callback) => {
        for (const { chunk } of pending) chunks.push(Buffer.from(chunk));
        callback();
      };
      const incoming = new IncomingMessage(new Socket());
      incoming.method = body === undefined ? 'GET' : 'POST';
      incoming.url = url.replace(base, '');
      incoming.headers = { host: '127.0.0.1' };
      if (body !== undefined) {
        incoming.headers['content-length'] = String(Buffer.byteLength(body));
        incoming.headers['content-type'] = 'application/octet-stream';
      }
      if (origin) incoming.headers.origin = origin;
      const outgoing = new ServerResponse(incoming);
      outgoing.assignSocket(socket);
      outgoing.once('error', reject);
      outgoing.once('finish', () => {
        const output = Buffer.concat(chunks).toString('utf8');
        resolve(new Response(output.slice(output.indexOf('\r\n\r\n') + 4), {
          status: outgoing.statusCode,
          headers: { 'Content-Type': String(outgoing.getHeader('Content-Type')) },
        }));
        socket.destroy();
        incoming.socket.destroy();
      });
      createServer(app).emit('request', incoming, outgoing);
      if (body !== undefined) incoming.push(Buffer.from(body));
      incoming.push(null);
    });
  }
  t.after(() => {
    if (previousPath === undefined) delete process.env.BLOCKS_DB_PATH;
    else process.env.BLOCKS_DB_PATH = previousPath;
    resetUploadsForTests();
    rmSync(directory, { recursive: true, force: true });
  });
  const post = (query: string, body: string | Uint8Array = csv, origin = base) => request(`${base}/api/uploads?${query}`, body, origin);

  const response = await post('filename=invented.csv&name=Invented%20prices&profile=alice');
  assert.equal(response.status, 201);
  const uploaded = await response.json() as UploadResponse;
  assert.match(uploaded.dataset.id, /^user:/);
  assert.equal(uploaded.dataset.name, 'Invented prices');
  assert.equal(uploaded.dataset.source, 'upload');
  assert.equal(uploaded.dataset.rowCount, 3);
  assert.deepEqual(uploaded.dataset.fields.map(({ name, type }) => [name, type]), [['date', 'date'], ['code', 'text'], ['price', 'number']]);
  assert.deepEqual(uploaded.preview, { columns: ['date', 'code', 'price'], rows });

  assert.deepEqual(uploaded.blankCounts, [0, 0, 0]);
  const blanks = await post('filename=invented-blanks.csv&profile=blank_counts', 'code,amount,note\nMADEUP_A,0,\nMADEUP_B,,"   "\nMADEUP_C,5,hello');
  assert.equal(blanks.status, 201);
  const withBlanks = await blanks.json() as UploadResponse;
  assert.deepEqual(withBlanks.blankCounts, [0, 1, 2]);
  assert.equal(withBlanks.preview.rows[0]?.[1], '0');

  const many = await post('filename=six.csv', `${csv}\n${rows.map((row) => row.join(',')).join('\n')}`);
  assert.equal(many.status, 201);
  const six = await many.json() as UploadResponse;
  assert.equal(six.dataset.name, 'six');
  assert.equal(six.dataset.rowCount, 6);
  assert.equal(six.preview.rows.length, 5);

  const tsv = await post('filename=invented.TSV&profile=invalid!', ['date\tcode\tprice', ...rows.map((row) => row.join('\t'))].join('\n'));
  assert.equal(tsv.status, 201);
  const tabular = await tsv.json() as UploadResponse;
  assert.deepEqual(tabular.preview.rows, rows);
  const listing = await request(`${base}/api/uploads?profile=alice`);
  assert.equal(listing.status, 200);
  assert.deepEqual(await listing.json(), { datasets: [uploaded.dataset] });
  assert.deepEqual(await (await request(`${base}/api/uploads?profile=bob`)).json(), { datasets: [] });
  assert.deepEqual(listUploads('default').map((dataset) => dataset.id).sort(), [six.dataset.id, tabular.dataset.id].sort());

  for (const [query, body, code] of [
    ['filename=file.txt', csv, 'UNSUPPORTED_FILE_TYPE'],
    ['filename=empty.csv', '', 'EMPTY_FILE'],
    ['filename=blank.csv', ' \n', 'NO_COLUMNS'],
    ['filename=prices.csv&name=', csv, 'INVALID_NAME'],
    [`filename=prices.csv&name=${'a'.repeat(81)}`, csv, 'INVALID_NAME'],
    ['filename=broken.xlsx', 'not an Excel file', 'INVALID_FILE'],
  ]) {
    const rejected = await post(query!, body!);
    assert.equal(rejected.status, 400);
    const result = await rejected.json();
    assert.equal(result.error.code, code);
    assert.deepEqual(Object.keys(result.error).sort(), ['code', 'message']);
  }
  const crossOrigin = await post('filename=prices.csv', csv, 'https://other.example');
  assert.equal(crossOrigin.status, 403);
  assert.equal((await crossOrigin.json()).error.code, 'ORIGIN_NOT_ALLOWED');
  const oversized = await post('filename=large.csv', new Uint8Array(20 * 1024 * 1024 + 1));
  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).error.code, 'FILE_TOO_LARGE');

  const stored = join(directory, 'uploads');
  assert.equal(readdirSync(stored).length, 4, 'only successful uploads are stored, with no temporary files');
  writeFileSync(join(stored, 'corrupt.json'), '{broken');
  writeFileSync(join(stored, 'invalid.json'), JSON.stringify({ dataset: { id: 'user:bad' }, rows: [], profile: 'alice' }));
  resetUploadsForTests();
  loadUploads();
  assert.deepEqual(findDataset(uploaded.dataset.id), uploaded.dataset);
  assert.deepEqual(getUploadRows(uploaded.dataset.id), rows);
  loadUploads();
  assert.equal(listAllDatasets().filter((dataset) => dataset.id === uploaded.dataset.id).length, 1);
  for (const read of [() => getUploadRows(uploaded.dataset.id), () => findDataset(uploaded.dataset.id), () => listAllDatasets()]) {
    resetUploadsForTests();
    read();
    assert.deepEqual(getUploadRows(uploaded.dataset.id), rows);
  }
  const child = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { findDataset, getUploadRows } from './src/data/catalogue.ts';
    console.log(JSON.stringify({ dataset: findDataset(${JSON.stringify(uploaded.dataset.id)}), rows: getUploadRows(${JSON.stringify(uploaded.dataset.id)}) }));
  `], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(child), { dataset: uploaded.dataset, rows });

  resetUploadsForTests();
  const doc: AppDocument = {
    meta: { name: 'Invented prices', description: 'Test upload', spec_version: '1.0' },
    params: [], compute: [], triggers: [], ui: { root: 'table', elements: {} },
    data: [{ key: 'prices', datasetHint: uploaded.dataset.id, fields: [
      { name: 'date', type: 'date', required: true },
      { name: 'code', type: 'text', required: true },
      { name: 'price', type: 'number', required: true },
    ] }],
  };
  const { slices, sources } = await fetchSlicesFor(doc);
  assert.deepEqual(slices.prices!.rows, rows.map(([date, code, price]) => ({ date, code, price: Number(price) })));
  assert.equal(sources[0]!.datasetSource, 'upload');
  assert.equal(sources[0]!.rows, 3);
});
