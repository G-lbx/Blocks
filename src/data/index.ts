// src/data/index.ts -- Rachel's data layer

export { callTushare, fetchTable, getCallStats, resetCallHistory } from './tushare-client.js';
export { parseCSV, inferSchema } from './file-upload.js';
export { registerUpload } from './register-upload.js';
import { listAllDatasets, findDataset } from './catalogue.js';
import { checkRequirements as doCheckRequirements } from './field-matcher.js';
import { isTradingDay as doIsTradingDay, nextTradingDay as doNextTradingDay, marketTimes as doMarketTimes, getCacheStats, clearCalendarCache } from './trading-cal.js';
import type { FieldType, FieldSpec, Dataset, DataRequirement, RequirementReport, SliceRequest, Slice } from './types.js';
export type { FieldType, FieldSpec, Dataset, DataRequirement, RequirementReport, SliceRequest, Slice };

export async function listDatasets(): Promise<Dataset[]> {
  return listAllDatasets();
}

export async function getDataset(id: string): Promise<Dataset | null> {
  return findDataset(id);
}

export async function resolveSlice(req: SliceRequest): Promise<Slice> {
  return {
    schema: [],
    rows: [],
    datasetVersion: '0.0.0',
  };
}

export async function checkRequirements(
  reqs: DataRequirement[],
  bindings?: Record<string, string>,
  mappings?: Record<string, Record<string, string>>,
): Promise<RequirementReport[]> {
  return doCheckRequirements(reqs, bindings, mappings);
}

export async function isTradingDay(date: string): Promise<boolean> {
  return doIsTradingDay(date);
}

export async function nextTradingDay(after: string): Promise<string> {
  return doNextTradingDay(after);
}

export async function marketTimes(date: string): Promise<{ open: string; close: string } | null> {
  return doMarketTimes(date);
}