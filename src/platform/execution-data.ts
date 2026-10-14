import type { Slice } from '../compute/run.ts';
import type { StoredApp } from './types.ts';

export type ResolvedExecutionData = {
  slices: Record<string, Slice>;
  datasetVersions: Record<string, string>;
  asOfDate?: string;
};

/** Explicit fixture-only boundary until the real data binding adapter is integrated. */
export type InventedDataAdapter = {
  kind: 'invented';
  id: string;
  label: string;
  resolve: (input: {
    app: StoredApp;
    params: Record<string, unknown>;
    bindings: Record<string, unknown>;
    mappings: Record<string, unknown>;
    signal?: AbortSignal;
  }) => Promise<ResolvedExecutionData>;
};
