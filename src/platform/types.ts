import type { AppDocument, FieldType } from '../app-schema/index.ts';

export type StoredApp = {
  id: string;
  doc: AppDocument;
  version: string;
  createdAt: string;
  updatedAt: string;
  profile: string;
};

export type RunRecord = {
  id: string;
  appId: string;
  appVersion: string;
  startedAt: string;
  status: 'ok' | 'partial' | 'failed';
  params: Record<string, unknown>;
  result?: {
    status: 'ok' | 'partial' | 'failed';
    outputs: Record<string, {
      schema: {
        name: string;
        label: string;
        type: FieldType;
        unit?: string;
        nullable: boolean;
      }[];
      rows: unknown[][];
    }>;
    failure?: { code: string; message: string; stepId?: string };
    asOfDate?: string;
    startedAt: string;
    durationMs: number;
  };
  failure?: { code: string; message: string };
  asOfDate?: string;
};
