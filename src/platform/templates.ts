import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { validateApplication } from '../validate/index.ts';
import { saveApp, setState } from './storage.ts';
import { saveUpload } from '../data/upload-store.ts';
import { addUpload } from '../data/catalogue.ts';
import type { Dataset } from '../data/types.ts';

export const templates = [
  { id: 'alpha-vista', name: 'AlphaVista', category: 'Research', description: 'Watchlist research, company comparisons and historical portfolio risk.' },
  { id: 'risk-rift', name: 'RiskRift', category: 'Risk review', description: 'Explainable financial checks, disclosure evidence and recorded review.' },
  { id: 'wealth-weave', name: 'WealthWeave', category: 'Client service', description: 'Client constraints, product eligibility, pipeline and follow-up work.' },
] as const;

const fixtureSchema = z.strictObject({
  label: z.string().min(1).max(200),
  requirements: z.record(z.string(), z.strictObject({
    fields: z.array(z.object({ name: z.string(), type: z.enum(['text', 'number', 'date', 'boolean']), nullable: z.boolean().optional(), unit: z.string().optional() })).min(1).max(100),
    rows: z.array(z.record(z.string(), z.union([z.string(), z.number().finite(), z.boolean(), z.null()]))).max(5000),
  })),
});

/** Definitions are portable; invented demonstration inputs are installed separately. */
export async function importTemplate(id: string, profile: string, uploadProfile: string, mode: 'demo' | 'connect') {
  const template = templates.find((item) => item.id === id);
  if (!template) return { kind: 'missing' as const };
  const raw = JSON.parse(await readFile(new URL(`../../examples/${template.id}.fin.json`, import.meta.url), 'utf8'));
  const checked = validateApplication(raw);
  if (!checked.ok) throw new Error('The bundled application definition is invalid.');
  const document = checked.document;
  const pending: { key: string; dataset: Dataset; rows: string[][] }[] = [];
  if (mode === 'demo') {
    const fixture = fixtureSchema.parse(JSON.parse(await readFile(new URL(`../../examples/fixtures/${template.id}.json`, import.meta.url), 'utf8')));
    for (const requirement of document.data) {
      const input = fixture.requirements[requirement.key];
      if (!input || requirement.fields.some((field) => !input.fields.some((column) => column.name === field.name && column.type === field.type))) {
        throw new Error('The invented inputs do not match the application requirements.');
      }
      const rows = input.rows.map((row) => input.fields.map((field) => {
        const value = row[field.name];
        if (value === null || value === undefined) return '';
        const valid = field.type === 'number' ? typeof value === 'number' && Number.isFinite(value)
          : field.type === 'boolean' ? typeof value === 'boolean'
            : typeof value === 'string';
        if (!valid) throw new Error('An invented input value has an invalid type.');
        return String(value);
      }));
      pending.push({ key: requirement.key, rows, dataset: {
        id: `user:${randomUUID()}`, name: `${template.name} demo · ${requirement.key}`.slice(0, 80), source: 'upload', rowCount: rows.length,
        fields: input.fields.map((field) => ({ ...field, label: field.name, nullable: field.nullable ?? true })),
        notes: `${fixture.label}. Invented inputs; calculations execute through Blocks.`,
      } });
    }
    document.meta.description = `Demo inputs — invented. ${document.meta.description}`.slice(0, 400);
  }
  for (const item of pending) { saveUpload(item.dataset, item.rows, uploadProfile); addUpload(item.dataset, item.rows); }
  const app = await saveApp(document, profile);
  if (pending.length) await setState(app.id, profile, {
    bindings: Object.fromEntries(pending.map((item) => [item.key, item.dataset.id])),
    params: Object.fromEntries(document.params.filter((param) => param.default !== undefined).map((param) => [param.key, param.default])),
    demo: { templateId: template.id, invented: true },
  });
  return { kind: 'imported' as const, appId: app.id, mode };
}
