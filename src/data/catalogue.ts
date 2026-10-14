import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import type { Dataset } from './types.ts';
import { loadUploads } from './upload-store.ts';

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

let uploadsLoaded = false;

function ensureUploadsLoaded(): void {
  if (uploadsLoaded) return;
  loadUploads();
  uploadsLoaded = true;
}

/** Test-only: simulate a fresh process without touching stored uploads. */
export function resetUploadsForTests(): void {
  uploadRegistry.length = 0;
  uploadRows.clear();
  uploadsLoaded = false;
}

export function addUpload(dataset: Dataset, rows: string[][] = []): void {
  const index = uploadRegistry.findIndex((existing) => existing.id === dataset.id);
  if (index === -1) uploadRegistry.push(dataset);
  else uploadRegistry[index] = dataset;
  uploadRows.set(dataset.id, rows);
}

export function getUploadRows(id: string): string[][] {
  ensureUploadsLoaded();
  return uploadRows.get(id) ?? [];
}

export function listAllDatasets(): Dataset[] {
  ensureUploadsLoaded();
  return [...loadTushareCatalogue(), ...uploadRegistry];
}

export function findDataset(id: string): Dataset | null {
  ensureUploadsLoaded();
  const tushare = loadTushareCatalogue().find((d) => d.id === id);
  if (tushare) return tushare;
  return uploadRegistry.find((d) => d.id === id) ?? null;
}
