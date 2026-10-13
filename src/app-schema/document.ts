import { z } from 'zod';
import { ICONS } from './icons.ts';
import { ParamDecl } from './params.ts';
import { DataRequirement } from './data.ts';
import { ComputeStep } from './compute.ts';
import { TriggerSpec } from './triggers.ts';
import { UiSpec } from './ui.ts';

/** The only specification version that exists today. `migrate()` is a hook that does nothing yet. */
export const CURRENT_SPEC_VERSION = '1.0';

/**
 * Where the document came from. Written for the audit trail and
 * NEVER read when deciding what to do with a document: there is exactly one install path,
 * and it does not branch on this field.
 */
export const Provenance = z.strictObject({
  created_by: z.enum(['platform', 'external']),
  model: z.string().min(1).max(120).optional(),
  tool: z.string().min(1).max(120).optional(),
  imported_at: z.string().min(1).max(40).optional(),
});

export const Meta = z.strictObject({
  name: z.string().min(1).max(80),
  /** The one plain-language sentence shown on the app card and in the header. */
  description: z.string().min(1).max(400),
  spec_version: z.string().min(1).max(16),
  icon: z.string().min(1).max(40).optional(),
  theme: z.enum(['daylight', 'night', 'paper', 'desk']).optional(),
  provenance: Provenance.optional(),
  updated_at: z.string().min(1).max(40).optional(),
});
export type Meta = z.infer<typeof Meta>;

/**
 * An application. One JSON file, six top-level sections, nothing else allowed at the root.
 *
 * It contains no data rows, no dataset identifiers, no file paths, no credentials and no URLs.
 * There is no field in this schema that could hold one.
 */
export const AppDocument = z.strictObject({
  meta: Meta,
  params: z.array(ParamDecl).max(40),
  data: z.array(DataRequirement).max(12),
  compute: z.array(ComputeStep).max(60),
  triggers: z.array(TriggerSpec).min(1).max(8),
  ui: UiSpec,
});
export type AppDocument = z.infer<typeof AppDocument>;

/** The exported envelope: the document plus one field naming the specification it follows. */
export const ExportEnvelope = AppDocument.extend({
  $schema: z.string().min(1).max(200).optional(),
});

export const ICON_NAMES = ICONS;
