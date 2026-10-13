import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { FieldType, FieldSpec, Dataset } from './types.js';

// ============================================================
// CSV Parser (RFC 4180 compliant, zero dependencies)
// ============================================================

export function parseCSV(content: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r') {
        if (next === '\n') {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
          i++;
        } else {
          currentRow.push(currentField);
          rows.push(currentRow);
          currentRow = [];
          currentField = '';
        }
      } else if (ch === '\n') {
        currentRow.push(currentField);
        rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField);
  }
  if (currentRow.length > 0) {
    rows.push(currentRow);
  }

  return rows;
}

// ============================================================
// BOM handling
// ============================================================

function stripBOM(content: string): string {
  if (content.charCodeAt(0) === 0xFEFF) {
    return content.slice(1);
  }
  return content;
}

// ============================================================
// Type Detection
// ============================================================

const DATE_PATTERN_YYYYMMDD = /^\d{8}$/;
const DATE_PATTERN_ISO = /^\d{4}-\d{2}-\d{2}$/;
const DATE_PATTERN_SLASH = /^\d{4}\/\d{2}\/\d{2}$/;

function isValidDateStr(s: string): boolean {
  if (DATE_PATTERN_YYYYMMDD.test(s)) {
    const y = parseInt(s.slice(0, 4), 10);
    const m = parseInt(s.slice(4, 6), 10);
    const d = parseInt(s.slice(6, 8), 10);
    return isValidDate(y, m, d);
  }
  if (DATE_PATTERN_ISO.test(s)) {
    const y = parseInt(s.slice(0, 4), 10);
    const m = parseInt(s.slice(5, 7), 10);
    const d = parseInt(s.slice(8, 10), 10);
    return isValidDate(y, m, d);
  }
  if (DATE_PATTERN_SLASH.test(s)) {
    const y = parseInt(s.slice(0, 4), 10);
    const m = parseInt(s.slice(5, 7), 10);
    const d = parseInt(s.slice(8, 10), 10);
    return isValidDate(y, m, d);
  }
  return false;
}

function isValidDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  if (y < 1900 || y > 2100) return false;
  const daysInMonth = new Date(y, m, 0).getDate();
  return d <= daysInMonth;
}

function isNumeric(s: string): boolean {
  const trimmed = s.trim();
  if (trimmed === '') return false;
  return !isNaN(Number(trimmed)) && isFinite(Number(trimmed));
}

function classifyValue(v: string): FieldType | null {
  const trimmed = v.trim();
  if (trimmed === '') return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'true' || lower === 'false' || lower === 'yes' || lower === 'no') return 'boolean';
  if (isNumeric(trimmed)) return 'number';
  if (isValidDateStr(trimmed)) return 'date';
  return 'text';
}

const TYPE_PRECEDENCE: FieldType[] = ['text', 'boolean', 'date', 'number'];

function mergeType(current: FieldType | null, candidate: FieldType | null): FieldType | null {
  if (candidate === null) return current;
  if (current === null) return candidate;
  if (current === candidate) return current;
  const curIdx = TYPE_PRECEDENCE.indexOf(current);
  const candIdx = TYPE_PRECEDENCE.indexOf(candidate);
  return curIdx < candIdx ? current : candidate;
}

// ============================================================
// Schema Inference
// ============================================================

export type InferSchemaResult = {
  fields: FieldSpec[];
  rows: string[][];
  coverageStart?: string;
  coverageEnd?: string;
};

export function inferSchema(headers: string[], rawRows: string[][]): InferSchemaResult {
  const colCount = headers.length;
  const fieldTypes: (FieldType | null)[] = new Array(colCount).fill(null);
  const fieldHasEmpty: boolean[] = new Array(colCount).fill(false);
  const fieldHasValue: boolean[] = new Array(colCount).fill(false);

  for (const row of rawRows) {
    for (let c = 0; c < colCount; c++) {
      const val = c < row.length ? row[c] : '';
      const trimmed = val.trim();
      if (trimmed === '') {
        fieldHasEmpty[c] = true;
        continue;
      }
      fieldHasValue[c] = true;
      const classified = classifyValue(trimmed);
      fieldTypes[c] = mergeType(fieldTypes[c], classified);
    }
  }

  const fields: FieldSpec[] = headers.map((name, c) => {
    let type = fieldTypes[c];
    if (type === null) type = 'text';
    const nullable = !fieldHasValue[c] || fieldHasEmpty[c];
    return {
      name: name.replace(/^\uFEFF/, ''),
      label: name.replace(/^\uFEFF/, ''),
      type,
      nullable,
    };
  });

  return { fields, rows: rawRows };
}

// ============================================================
// Excel Parsing (requires xlsx package)
// ============================================================

async function parseExcel(filePath: string): Promise<InferSchemaResult> {
  let XLSX: any;
  try {
    XLSX = await import('xlsx');
  } catch {
    throw new Error(
      'Excel support requires the "xlsx" package. Install it: npm install xlsx'
    );
  }

  const buf = readFileSync(filePath);
  const workbook = XLSX.read(buf, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('Excel file contains no sheets');
  }

  const sheet = workbook.Sheets[sheetName];
  const data: string[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  if (data.length === 0) {
    return { fields: [], rows: [] };
  }

  const headers = data[0].map((h: unknown) => String(h));
  const rows = data.slice(1).map((row: unknown[]) =>
    row.map((cell: unknown) => (cell == null ? '' : String(cell)))
  );

  return inferSchema(headers, rows);
}

// ============================================================
// File Upload: registerUpload
// ============================================================

const CSV_EXTENSIONS = ['.csv', '.tsv'];
const EXCEL_EXTENSIONS = ['.xlsx', '.xls', '.xlsm'];

function isCSV(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return CSV_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function isExcel(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  return EXCEL_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export async function registerUpload(filePath: string, name: string): Promise<Dataset> {
  let result: InferSchemaResult;

  if (isCSV(filePath)) {
    const raw = readFileSync(filePath, 'utf-8');
    const cleaned = stripBOM(raw);
    const isTSV = filePath.toLowerCase().endsWith('.tsv');
    if (isTSV) {
      const lines = cleaned.split('\n').filter((l) => l.trim() !== '');
      const rows = lines.map((l) => l.split('\t'));
      if (rows.length === 0) {
        return { id: `user:${randomUUID().slice(0, 8)}`, name, source: 'upload', fields: [], rowCount: 0 };
      }
      result = inferSchema(rows[0], rows.slice(1));
    } else {
      const parsed = parseCSV(cleaned);
      if (parsed.length === 0) {
        return { id: `user:${randomUUID().slice(0, 8)}`, name, source: 'upload', fields: [], rowCount: 0 };
      }
      result = inferSchema(parsed[0], parsed.slice(1));
    }
  } else if (isExcel(filePath)) {
    result = await parseExcel(filePath);
  } else {
    throw new Error(
      `Unsupported file type: "${filePath}". Supported types: .csv, .tsv, .xlsx, .xls, .xlsm`
    );
  }

  if (result.fields.length === 0) {
    return {
      id: `user:${randomUUID().slice(0, 8)}`,
      name,
      source: 'upload',
      fields: [],
      rowCount: 0,
    };
  }

  const id = `user:${randomUUID().slice(0, 8)}`;

  return {
    id,
    name,
    source: 'upload',
    fields: result.fields,
    rowCount: result.rows.length,
  };
}