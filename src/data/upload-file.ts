// src/data/upload-file.ts
// Register a user-uploaded spreadsheet from its raw bytes: validate, parse every
// sheet, register each sheet as a Dataset, and attach a basic analysis.

import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseUploadFile } from './file-upload.ts';
import { addUpload } from './catalogue.ts';
import { analyzeTable, type TableAnalysis } from './analyze.ts';
import type { Dataset } from './types.ts';

const SUPPORTED_EXTENSIONS = ['.csv', '.tsv', '.xlsx', '.xls', '.xlsm'];

export type UploadedSheet = {
  name: string;
  dataset: Dataset;
  headers: string[];
  rows: string[][];
  analysis: TableAnalysis;
};

function registerSheet(name: string, sheet: ReturnType<typeof parseUploadFile>[number], uploadName: string): UploadedSheet {
  const dataset: Dataset = {
    id: `user:${randomUUID().slice(0, 8)}`,
    name: name === 'Sheet1' ? uploadName : `${uploadName} - ${name}`,
    source: 'upload',
    fields: sheet.fields,
    rowCount: sheet.rows.length,
  };
  addUpload(dataset, sheet.rows);
  return {
    name,
    dataset,
    headers: sheet.headers,
    rows: sheet.rows,
    analysis: analyzeTable(sheet.fields, sheet.rows),
  };
}

export function registerUploadedFile(buffer: Buffer, filename: string, name: string): UploadedSheet[] {
  const extension = extname(filename).toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    throw new Error(
      `Unsupported file type: "${filename}". Supported types: .csv, .tsv, .xlsx, .xls, .xlsm`
    );
  }

  const directory = mkdtempSync(join(tmpdir(), 'blocks-upload-'));
  const filePath = join(directory, filename);
  try {
    writeFileSync(filePath, buffer);
    return parseUploadFile(filePath).map((sheet) => registerSheet(sheet.name, sheet, name));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
