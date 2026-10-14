import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseMarkdownTables, parseMarkdownDocument } from '../src/data/markdown-tables.ts';
import { parseUploadFile } from '../src/data/file-upload.ts';

/**
 * Every row in this file is invented. Nothing here is real market data.
 */

test('parseMarkdownTables extracts every pipe table and strips inline formatting', () => {
  const md = [
    '# Title',
    '',
    '| code | price |',
    '| --- | ---: |',
    '| **000001** | `12.5` |',
    '| 000002 | 13 |',
    '',
    '| name | note |',
    '| :--- | --- |',
    '| A | x |',
  ].join('\n');

  const tables = parseMarkdownTables(md);
  assert.equal(tables.length, 2);
  assert.deepEqual(tables[0]!.headers, ['code', 'price']);
  assert.deepEqual(tables[0]!.rows, [['000001', '12.5'], ['000002', '13']]);
  assert.deepEqual(tables[1]!.headers, ['name', 'note']);
  assert.deepEqual(tables[1]!.rows, [['A', 'x']]);
});

test('parseMarkdownTables ignores tables inside code fences', () => {
  const md = [
    '```',
    '| not | a |',
    '| --- | --- |',
    '| table | row |',
    '```',
    '',
    '| real | col |',
    '| --- | --- |',
    '| 1 | 2 |',
  ].join('\n');

  const tables = parseMarkdownTables(md);
  assert.equal(tables.length, 1);
  assert.deepEqual(tables[0]!.headers, ['real', 'col']);
});

test('parseUploadFile reads each Markdown table as a sheet', () => {
  const dir = mkdtempSync(join(tmpdir(), 'blocks-md-'));
  const file = join(dir, 'data.md');
  writeFileSync(file, '| code | price |\n| --- | --- |\n| 000001 | 10 |\n| 000002 | 20 |\n', 'utf-8');

  const sheets = parseUploadFile(file);
  assert.equal(sheets.length, 1);
  const sheet = sheets[0]!;
  assert.deepEqual(sheet.headers, ['code', 'price']);
  assert.equal(sheet.rows.length, 2);
  assert.equal(sheet.fields.find((f) => f.name === 'code')?.type, 'text');
  assert.equal(sheet.fields.find((f) => f.name === 'price')?.type, 'number');
});

test('parseMarkdownDocument separates the prose description from the tables', () => {
  const md = [
    '# My App',
    '',
    'Shows the biggest daily movers.',
    '',
    '| code | price |',
    '| --- | --- |',
    '| 000001 | 10 |',
    '',
    '## Notes',
    '',
    'Uses daily data.',
  ].join('\n');

  const document = parseMarkdownDocument(md);
  assert.equal(document.tables.length, 1);
  assert.match(document.description, /# My App/);
  assert.match(document.description, /Shows the biggest daily movers/);
  assert.match(document.description, /## Notes/);
  assert.doesNotMatch(document.description, /\| code \|/);
});
