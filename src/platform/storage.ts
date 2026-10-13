import { randomUUID } from 'node:crypto';
import { AppDocument as DocumentSchema, appVersion } from '../app-schema/index.ts';
import type { AppDocument } from '../app-schema/index.ts';
import type { RunRecord, StoredApp } from './types.ts';

export const STUB = true;

const apps = new Map<string, StoredApp>();
const runs = new Map<string, RunRecord>();
const states = new Map<string, Map<string, Record<string, unknown>>>();

export async function saveApp(doc: AppDocument, profile: string): Promise<StoredApp> {
  const document = DocumentSchema.parse(doc);
  const now = new Date().toISOString();
  const app: StoredApp = {
    id: randomUUID(),
    doc: document,
    version: appVersion(document),
    createdAt: now,
    updatedAt: now,
    profile,
  };
  apps.set(app.id, structuredClone(app));
  return structuredClone(app);
}

export async function listApps(profile: string): Promise<StoredApp[]> {
  return Array.from(apps.values())
    .filter((app) => app.profile === profile)
    .map((app) => structuredClone(app));
}

export async function getApp(id: string): Promise<StoredApp | null> {
  const app = apps.get(id);
  return app ? structuredClone(app) : null;
}

export async function deleteApp(id: string): Promise<void> {
  apps.delete(id);
  states.delete(id);
  for (const [runId, run] of runs) {
    if (run.appId === id) runs.delete(runId);
  }
}

export async function saveRun(rec: RunRecord): Promise<void> {
  if (!apps.has(rec.appId)) throw new Error('Application not found.');
  runs.set(rec.id, structuredClone(rec));
}

export async function listRuns(appId: string, limit?: number): Promise<RunRecord[]> {
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 0)) {
    throw new Error('Run limit must be a non-negative integer.');
  }
  const records = Array.from(runs.values())
    .filter((run) => run.appId === appId)
    .sort((left, right) => right.startedAt.localeCompare(left.startedAt));
  return (limit === undefined ? records : records.slice(0, limit))
    .map((run) => structuredClone(run));
}

export async function getState(appId: string, profile: string): Promise<Record<string, unknown>> {
  return structuredClone(states.get(appId)?.get(profile) ?? {});
}

export async function setState(appId: string, profile: string, v: Record<string, unknown>): Promise<void> {
  const app = apps.get(appId);
  if (!app || app.profile !== profile) throw new Error('Application not found for this profile.');
  let profiles = states.get(appId);
  if (!profiles) {
    profiles = new Map();
    states.set(appId, profiles);
  }
  profiles.set(profile, structuredClone(v));
}
