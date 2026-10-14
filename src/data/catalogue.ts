import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import type { Dataset } from './types.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));

let _tushareCatalogue: Dataset[] | null = null;

function loadTushareCatalogue(): Dataset[] {
  if (_tushareCatalogue) return _tushareCatalogue;
  const jsonPath = resolve(__dirname, '../../fixtures/catalogue.json');
  const raw = readFileSync(jsonPath, 'utf-8');
  _tushareCatalogue = JSON.parse(raw) as Dataset[];
  return _tushareCatalogue;
}

const uploadRegistry: Dataset[] = [];
const uploadRows = new Map<string, string[][]>();

export function addUpload(dataset: Dataset, rows: string[][] = []): void {
  uploadRegistry.push(dataset);
  uploadRows.set(dataset.id, rows);
}

export function getUploadRows(id: string): string[][] {
  return uploadRows.get(id) ?? [];
}

export function listAllDatasets(): Dataset[] {
  return [...loadTushareCatalogue(), ...uploadRegistry];
}

export function findDataset(id: string): Dataset | null {
  const tushare = loadTushareCatalogue().find((d) => d.id === id);
  if (tushare) return tushare;
  return uploadRegistry.find((d) => d.id === id) ?? null;
}