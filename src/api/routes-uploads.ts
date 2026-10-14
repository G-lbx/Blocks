import { Router, raw } from 'express';
import type { ErrorRequestHandler } from 'express';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { sameOrigin } from './same-origin.ts';
import { datasetProfile } from '../platform/browser-profile.ts';
import { registerUpload } from '../data/file-upload.ts';
import { addUpload } from '../data/catalogue.ts';
import { listUploads, saveUpload } from '../data/upload-store.ts';

export const uploadRouter = Router();

uploadRouter.get('/api/uploads', (request, response) => {
  response.json({ datasets: listUploads(datasetProfile(request, request.query.profile)) });
});

uploadRouter.post('/api/uploads', sameOrigin, raw({ type: () => true, limit: '20mb' }), async (request, response) => {
  const filename = request.query.filename;
  const extension = typeof filename === 'string' ? extname(filename).toLowerCase() : '';
  if (!['.csv', '.tsv', '.xlsx', '.xls', '.xlsm', '.md'].includes(extension)) {
    response.status(400).json({ error: { code: 'UNSUPPORTED_FILE_TYPE', message: 'Upload a CSV, TSV, Excel or Markdown file.' } });
    return;
  }
  const name = request.query.name ?? basename(filename as string, extname(filename as string));
  if (typeof name !== 'string' || !name.trim() || name.length > 80) {
    response.status(400).json({ error: { code: 'INVALID_NAME', message: 'Use a dataset name between 1 and 80 characters.' } });
    return;
  }
  if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
    response.status(400).json({ error: { code: 'EMPTY_FILE', message: 'Upload a file containing columns and data.' } });
    return;
  }

  const directory = await mkdtemp(join(tmpdir(), 'blocks-upload-'));
  let upload;
  try {
    const path = join(directory, `file${extension}`);
    await writeFile(path, request.body);
    try {
      upload = await registerUpload(path, name);
    } catch {
      response.status(400).json({ error: { code: 'INVALID_FILE', message: 'The file could not be read as a table.' } });
      return;
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
  const { dataset, rows } = upload;
  if (dataset.fields.length === 0 || dataset.fields.every((field) => !field.name.trim())) {
    response.status(400).json({ error: { code: 'NO_COLUMNS', message: 'The file must have column headers.' } });
    return;
  }
  saveUpload(dataset, rows, datasetProfile(request, request.query.profile));
  addUpload(dataset, rows);
  const blankCounts = dataset.fields.map((_, index) => rows.reduce((total, row) => total + (row[index] === undefined || row[index] === null || row[index]!.trim() === '' ? 1 : 0), 0));
  response.status(201).json({ dataset, blankCounts, preview: { columns: dataset.fields.map((field) => field.name), rows: rows.slice(0, 5) } });
});

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) { next(error); return; }
  const status = error && typeof error === 'object' && 'status' in error ? error.status : undefined;
  if (status === 413) {
    response.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: 'Upload a file no larger than 20 MB.' } });
  } else if (status === 400) {
    response.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'The upload request could not be read.' } });
  } else {
    response.status(500).json({ error: { code: 'UPLOAD_FAILED', message: 'The upload could not be stored or read. Please try again.' } });
  }
};
uploadRouter.use('/api/uploads', handleError);
