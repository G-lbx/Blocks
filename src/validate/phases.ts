import { z } from 'zod';
import {
  CURRENT_SPEC_VERSION, ELEMENT_SCHEMA, ICONS, Meta, OPERATION_STEP,
  ParamDecl, DataRequirement, STEP_SCHEMA, TriggerSpec,
} from '../app-schema/index.ts';
import { ERROR_CODES, issue, type ErrorCode, type ValidationIssue } from './errors.ts';

type Path = (string | number)[];
const CODE = (c: ErrorCode) => ERROR_CODES[c];

/* ------------------------------------------------------------------ *
 * Mapping one Zod issue to one of our published error codes.
 * ------------------------------------------------------------------ */

/** Resolve the value a Zod issue points at, so "missing" and "wrong type" are told apart. */
function valueAt(root: unknown, path: ReadonlyArray<string | number>): unknown {
  let node: unknown = root;
  for (const key of path) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string | number, unknown>)[key as string];
  }
  return node;
}

function codeFor(i: z.core.$ZodIssue, present: boolean): ErrorCode {
  switch (i.code) {
    case 'invalid_type':
      // Zod does not put the offending value on the issue, so asking whether the field
      // exists is the only way to tell "you forgot this" from "this is the wrong type".
      return present ? 'E_SCHEMA_TYPE' : 'E_SCHEMA_REQUIRED';
    case 'unrecognized_keys':
      return 'E_SCHEMA_UNKNOWN_KEY';
    case 'invalid_value':
      return 'E_SCHEMA_ENUM';
    case 'too_small':
    case 'too_big':
    case 'not_multiple_of':
      return 'E_SCHEMA_RANGE';
    case 'invalid_format':
      return 'E_SCHEMA_PATTERN';
    case 'invalid_union':
      return 'E_SCHEMA_UNION';
    default:
      return 'E_SCHEMA_CUSTOM';
  }
}

function hintFor(code: ErrorCode, i: z.core.$ZodIssue): string | undefined {
  switch (code) {
    case 'E_SCHEMA_REQUIRED':
      return 'Add this field.';
    case 'E_SCHEMA_UNKNOWN_KEY': {
      const keys = (i as { keys?: string[] }).keys ?? [];
      return `Remove ${keys.map((k) => `"${k}"`).join(', ')}. It is not part of the specification, so it is probably a typo.`;
    }
    case 'E_SCHEMA_ENUM':
      return 'Use one of the listed choices exactly as written.';
    case 'E_SCHEMA_TYPE':
      return `Change this value to a ${(i as { expected?: string }).expected ?? 'valid value'}.`;
    case 'E_SCHEMA_RANGE':
      return 'Bring this value inside the allowed range.';
    default:
      return undefined;
  }
}

/**
 * Turn Zod's issues into ours.
 *
 * `unrecognized_keys` reports at the PARENT path with the offending keys in a separate
 * field, so a naive mapping points at the object instead of the typo. Each key gets its
 * own issue at its own pointer here.
 */
export function fromZod(error: z.ZodError, base: Path = [], subject?: unknown): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  for (const i of error.issues) {
    const path = i.path as Path;
    const present = subject === undefined ? i.input !== undefined : valueAt(subject, path) !== undefined;
    const code = codeFor(i, present);
    const at = [...base, ...path];
    if (i.code === 'unrecognized_keys') {
      for (const key of i.keys) {
        out.push(
          issue(code, [...at, key], `"${key}" is not part of the specification.`, {
            received: key,
            hint: hintFor(code, i),
          }),
        );
      }
      continue;
    }
    const actual = subject === undefined ? i.input : valueAt(subject, path);
    out.push(
      issue(code, at, i.message, {
        expected: (i as { expected?: string }).expected,
        received: present ? (Array.isArray(actual) ? 'a list' : actual === null ? 'null' : typeof actual) : 'nothing',
        hint: hintFor(code, i),
      }),
    );
  }
  return out;
}

/** Validate one value against one schema and report at `base`. */
function check(schema: z.ZodType, value: unknown, base: Path, out: ValidationIssue[]): void {
  const r = schema.safeParse(value);
  if (!r.success) out.push(...fromZod(r.error, base, value));
}

/* ------------------------------------------------------------------ *
 * Phase 1 — parse
 * ------------------------------------------------------------------ */

/**
 * Pull the JSON object out of text that may be wrapped in a code fence or surrounded by
 * prose, which is what happens when someone copies an answer out of a chat window.
 * C10's import path requires tolerating this and recording it as a warning.
 */
function unwrap(text: string): { json: string; wrapped: boolean } {
  // The whole text first. A valid document whose description happens to contain a code
  // fence must never be replaced by whatever is inside that fence.
  try {
    JSON.parse(text);
    return { json: text, wrapped: false };
  } catch {
    // not JSON on its own, so look for a document inside it
  }
  const fence = /```(?:json|JSON)?\s*([\s\S]*?)```/.exec(text);
  if (fence?.[1]?.trim()) {
    const inner = fence[1].trim();
    try { JSON.parse(inner); return { json: inner, wrapped: true }; } catch { /* keep looking */ }
  }
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first !== -1 && last > first) {
    const inner = text.slice(first, last + 1);
    try { JSON.parse(inner); return { json: inner, wrapped: true }; } catch { /* fall through */ }
  }
  return { json: text, wrapped: false };
}

export function parsePhase(input: unknown): { issues: ValidationIssue[]; value?: Record<string, unknown> } {
  if (typeof input === 'string') {
    const text = input.trim();
    if (text === '') {
      return {
        issues: [issue('E_PARSE_EMPTY', [], CODE('E_PARSE_EMPTY'), {
          hint: 'Paste or save the application first. It should start with { and contain meta, params, data, compute, triggers and ui.',
        })],
      };
    }
    const { json, wrapped } = unwrap(text);
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch (e) {
      return {
        issues: [
          issue('E_PARSE_JSON', [], `The file is not valid JSON: ${(e as Error).message}`, {
            hint: 'Check for a missing comma, a trailing comma, or a missing closing brace.',
          }),
        ],
      };
    }
    const inner = parsePhase(parsed);
    if (wrapped && inner.value) {
      inner.issues.push(
        issue('W_SURROUNDING_TEXT', [], 'This was wrapped in a code fence or surrounded by text. It was read anyway.', {
          hint: 'No action needed. Saving the file on its own avoids the warning.',
        }),
      );
    }
    return inner;
  }
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return {
      issues: [
        issue('E_PARSE_NOT_OBJECT', [], CODE('E_PARSE_NOT_OBJECT'), {
          received: input === null ? 'null' : Array.isArray(input) ? 'a list' : typeof input,
          hint: 'Wrap everything in one object with the six sections: meta, params, data, compute, triggers, ui.',
        }),
      ],
    };
  }
  return { issues: [], value: input as Record<string, unknown> };
}

/* ------------------------------------------------------------------ *
 * Phase 2 — schema
 *
 * Each part of the document is checked against exactly one schema, chosen by its own
 * discriminator. Checking against a union instead would report every branch's failures
 * at once: a step with a valid `kind` and one bad parameter would also be told it should
 * have been SQL. The repair cycle consumes these objects, so the noise matters.
 * ------------------------------------------------------------------ */

const ROOT_KEYS = ['meta', 'params', 'data', 'compute', 'triggers', 'ui'] as const;

/**
 * The one envelope field an exported application carries. It is part of the export
 * format, so it must not be reported: otherwise every file we produce fails our own
 * check, which would break both export and the import demonstration.
 */
export const ENVELOPE_KEYS = ['$schema'] as const;

export function schemaPhase(doc: Record<string, unknown>): ValidationIssue[] {
  const out: ValidationIssue[] = [];

  // --- the specification version first, so a wrong one returns one error, not forty ---
  const meta = doc.meta;
  const version = (meta as { spec_version?: unknown } | undefined)?.spec_version;
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) {
    out.push(issue('E_SCHEMA_REQUIRED', ['meta'], 'The meta section is missing.', { hint: 'Add meta with name, description and spec_version.' }));
    return out;
  }
  if (typeof version !== 'string') {
    return [
      issue('E_SCHEMA_SPEC_VERSION', ['meta', 'spec_version'], 'The specification version is missing.', {
        expected: CURRENT_SPEC_VERSION,
        hint: `Set meta.spec_version to "${CURRENT_SPEC_VERSION}".`,
      }),
    ];
  }
  if (version !== CURRENT_SPEC_VERSION) {
    return [
      issue('E_SCHEMA_SPEC_VERSION', ['meta', 'spec_version'], `Specification version "${version}" is not supported.`, {
        expected: CURRENT_SPEC_VERSION,
        received: version,
        hint: `This platform reads version ${CURRENT_SPEC_VERSION}.`,
      }),
    ];
  }

  // --- unknown and missing top-level sections ---
  for (const key of Object.keys(doc)) {
    if ((ENVELOPE_KEYS as readonly string[]).includes(key)) continue;
    if (!(ROOT_KEYS as readonly string[]).includes(key)) {
      out.push(issue('E_SCHEMA_UNKNOWN_KEY', [key], `"${key}" is not one of the six sections of an application.`, {
        received: key,
        expected: ROOT_KEYS.join(', '),
        hint: `Remove "${key}". Only ${ROOT_KEYS.join(', ')} are allowed.`,
      }));
    }
  }
  const expectArray = (key: 'params' | 'data' | 'compute' | 'triggers') => {
    const v = doc[key];
    if (!Array.isArray(v)) {
      out.push(issue(v === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_TYPE', [key], `${key} must be a list.`, {
        expected: 'a list',
        received: v === undefined ? 'nothing' : Array.isArray(v) ? 'a list' : typeof v,
        hint: `Set ${key} to a list. An empty list is allowed for params and data.`,
      }));
      return undefined;
    }
    return v;
  };

  check(Meta, meta, ['meta'], out);
  const icon = (meta as { icon?: unknown }).icon;
  if (typeof icon === 'string' && !(ICONS as readonly string[]).includes(icon)) {
    out.push(issue('W_UNKNOWN_ICON', ['meta', 'icon'], `"${icon}" is not an icon we ship.`, {
      received: icon,
      hint: `Use one of: ${ICONS.join(', ')}.`,
    }));
  }

  const params = expectArray('params');
  if (params) params.forEach((p, i) => check(ParamDecl, p, ['params', i], out));

  const data = expectArray('data');
  if (data) data.forEach((d, i) => check(DataRequirement, d, ['data', i], out));

  // --- compute: route each step to its exact branch ---
  const compute = expectArray('compute');
  if (compute) {
    compute.forEach((step, i) => {
      const at: Path = ['compute', i];
      if (typeof step !== 'object' || step === null || Array.isArray(step)) {
        out.push(issue('E_SCHEMA_TYPE', at, 'A calculation step must be an object.', { hint: 'Give it an id, a kind, and the fields that kind needs.' }));
        return;
      }
      const kind = (step as { kind?: unknown }).kind;
      if (typeof kind !== 'string' || !Object.hasOwn(STEP_SCHEMA, kind)) {
        out.push(issue(kind === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_ENUM', [...at, 'kind'], 'A step needs a kind.', {
          expected: Object.keys(STEP_SCHEMA).join(' | '),
          received: kind === undefined ? 'nothing' : String(kind),
          hint: `Set kind to one of ${Object.keys(STEP_SCHEMA).join(', ')}.`,
        }));
        return;
      }
      if (kind === 'operation') {
        const op = (step as { op?: unknown }).op;
        if (typeof op !== 'string' || !Object.hasOwn(OPERATION_STEP, op)) {
          const names = Object.keys(OPERATION_STEP);
          out.push(issue(op === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_ENUM', [...at, 'op'], 'A step of kind "operation" needs a supported operation name.', {
            expected: names.join(' | '),
            received: op === undefined ? 'nothing' : String(op),
            hint: op === 'ai'
              ? 'The AI step has its own kind. Use kind "ai" instead of kind "operation" with op "ai".'
              : `Use one of: ${names.join(', ')}.`,
          }));
          return;
        }
        check(OPERATION_STEP[op]!, step, at, out);
        return;
      }
      check(STEP_SCHEMA[kind as keyof typeof STEP_SCHEMA] as unknown as z.ZodType, step, at, out);
    });
  }

  // --- triggers ---
  const triggers = expectArray('triggers');
  if (triggers) {
    if (triggers.length === 0) {
      out.push(issue('E_NO_TRIGGER', ['triggers'], CODE('E_NO_TRIGGER'), { hint: 'Add at least { "kind": "manual" }.' }));
    }
    triggers.forEach((t, i) => check(TriggerSpec, t, ['triggers', i], out));
  }

  // --- ui: route each element to its exact branch ---
  const ui = doc.ui;
  if (typeof ui !== 'object' || ui === null || Array.isArray(ui)) {
    out.push(issue(ui === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_TYPE', ['ui'], 'The ui section must be an object with a root and a map of elements.', {
      hint: 'Set ui to { "root": "page", "elements": { "page": { "type": "Section", "children": [] } } }.',
    }));
    return out;
  }
  const root = (ui as { root?: unknown }).root;
  const elements = (ui as { elements?: unknown }).elements;
  for (const key of Object.keys(ui)) {
    if (key !== 'root' && key !== 'elements') {
      out.push(issue('E_SCHEMA_UNKNOWN_KEY', ['ui', key], `"${key}" is not part of the ui section.`, { received: key, hint: `Remove "${key}". Only root and elements are allowed.` }));
    }
  }
  if (typeof root !== 'string') {
    out.push(issue(root === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_TYPE', ['ui', 'root'], 'ui.root must name one element.', { hint: 'Set ui.root to the id of the outermost element.' }));
  }
  if (typeof elements !== 'object' || elements === null || Array.isArray(elements)) {
    out.push(issue(elements === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_TYPE', ['ui', 'elements'], 'ui.elements must be a map of element id to element.', { hint: 'Use { "page": { "type": "Section", "children": [] } }.' }));
    return out;
  }
  for (const [id, el] of Object.entries(elements as Record<string, unknown>)) {
    const at: Path = ['ui', 'elements', id];
    if (typeof el !== 'object' || el === null || Array.isArray(el)) {
      out.push(issue('E_SCHEMA_TYPE', at, 'An element must be an object.', { hint: 'Give it a type and the properties that type needs.' }));
      continue;
    }
    const type = (el as { type?: unknown }).type;
    if (typeof type !== 'string' || !Object.hasOwn(ELEMENT_SCHEMA, type)) {
      out.push(issue(type === undefined ? 'E_SCHEMA_REQUIRED' : 'E_SCHEMA_ENUM', [...at, 'type'], 'An element needs a supported type.', {
        expected: Object.keys(ELEMENT_SCHEMA).join(' | '),
        received: type === undefined ? 'nothing' : String(type),
        hint: `Use one of: ${Object.keys(ELEMENT_SCHEMA).join(', ')}.`,
      }));
      continue;
    }
    check(ELEMENT_SCHEMA[type]! as unknown as z.ZodType, el, at, out);
  }

  return out;
}
