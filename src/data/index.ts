// src/data/index.ts -- Rachel's data layer

export { callTushare, fetchTable, getCallStats, resetCallHistory } from './tushare-client.ts';
export { parseCSV, inferSchema } from './file-upload.ts';
export { registerUpload } from './register-upload.ts';
import { listAllDatasets, findDataset } from './catalogue.ts';
import { checkRequirements as doCheckRequirements } from './field-matcher.ts';
import { isTradingDay as doIsTradingDay, nextTradingDay as doNextTradingDay, marketTimes as doMarketTimes, getCacheStats, clearCalendarCache } from './trading-cal.ts';
import type { FieldType, FieldSpec, Dataset, DataRequirement, RequirementReport, SliceRequest, Slice } from './types.ts';
export type { FieldType, FieldSpec, Dataset, DataRequirement, RequirementReport, SliceRequest, Slice };

export async function listDatasets(): Promise<Dataset[]> {
  return listAllDatasets();
}

export async function getDataset(id: string): Promise<Dataset | null> {
  return findDataset(id);
}

/**
 * Not implemented yet.
 *
 * It must throw rather than return an empty slice. An empty result is indistinguishable
 * from a query that legitimately matched nothing, so a caller would report that the
 * application ran and found nothing instead of reporting that the data layer is absent.
 */
export async function resolveSlice(_req: SliceRequest): Promise<Slice> {
  throw new Error('resolveSlice is not implemented yet');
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