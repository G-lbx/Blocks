import { registerUpload as parseAndRegister } from './file-upload.js';
import { addUpload } from './catalogue.js';
import type { Dataset } from './types.js';

export async function registerUpload(filePath: string, name: string): Promise<Dataset> {
  const dataset = await parseAndRegister(filePath, name);
  addUpload(dataset);
  return dataset;
}