import { z } from 'zod';
import { boundedRecord, ColumnName, Identifier } from './fields.ts';

/**
 * The 12 screen elements. This catalogue is the AI's entire vocabulary for the screen.
 * It is deliberately short: every extra element is one more thing to get wrong, which
 * makes every application less reliable.
 *
 * No element accepts a colour, a font or a pixel size. An element may carry `tone`,
 * which the active theme turns into real colours.
 */
export const Tone = z.enum(['default', 'positive', 'negative', 'warning', 'muted']);

const base = { tone: Tone.optional() };

/** An element id, used as the key in `ui.elements` and in a Section's `children`. */
export const ElementId = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'must be lower-case letters, digits and underscores');

const Column = z.strictObject({
  col: ColumnName,
  label: z.string().min(1).max(60).optional(),
  format: z.enum(['text', 'number', 'money', 'percent', 'date', 'integer']).optional(),
});

const ELEMENTS = [
  /** 1. the only container */
  z.strictObject({
    ...base,
    type: z.literal('Section'),
    title: z.string().min(1).max(120).optional(),
    columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
    children: z.array(ElementId).max(32),
  }),

  /** 2. prose */
  z.strictObject({
    ...base,
    type: z.literal('Text'),
    text: z.string().min(1).max(4000),
    emphasis: z.enum(['heading', 'body', 'caption']).default('body'),
  }),

  /** 3. one big number */
  z.strictObject({
    ...base,
    type: z.literal('Metric'),
    label: z.string().min(1).max(60),
    from: Identifier,
    value: ColumnName,
    change: ColumnName.optional(),
    format: z.enum(['number', 'money', 'percent', 'integer']).default('number'),
    unit: z.string().min(1).max(16).optional(),
  }),

  /** 4. rows and typed columns */
  z.strictObject({
    ...base,
    type: z.literal('Table'),
    title: z.string().min(1).max(120).optional(),
    from: Identifier,
    columns: z.array(Column).min(1).max(40),
    emptyHint: z.string().min(1).max(200).optional(),
    pageSize: z.number().int().min(5).max(200).default(25),
  }),

  /** 5. one chart element, four kinds. Daily data only: no intraday, no streaming. */
  z.strictObject({
    ...base,
    type: z.literal('Chart'),
    title: z.string().min(1).max(120).optional(),
    chart: z.enum(['line', 'bar', 'candlestick', 'heatmap']),
    from: Identifier,
    x: ColumnName,
    /** `line` and `bar` take one or more series. */
    y: z.array(ColumnName).max(8).optional(),
    /** `candlestick` needs all four price columns. */
    ohlc: z.strictObject({ open: ColumnName, high: ColumnName, low: ColumnName, close: ColumnName }).optional(),
    /** `heatmap` needs a second axis and a value. */
    heat: z.strictObject({ y: ColumnName, value: ColumnName }).optional(),
    stacked: z.boolean().optional(),
  })
    .refine((e) => e.chart !== 'candlestick' || e.ohlc !== undefined, {
      error: 'ohlc is required for a candlestick chart',
      path: ['ohlc'],
    })
    .refine((e) => e.chart !== 'heatmap' || e.heat !== undefined, {
      error: 'heat is required for a heatmap',
      path: ['heat'],
    })
    .refine((e) => !(e.chart === 'line' || e.chart === 'bar') || (e.y !== undefined && e.y.length > 0), {
      error: 'y needs at least one column for a line or bar chart',
      path: ['y'],
    }),

  /** 6. a coloured note box — "this one is serious" */
  z.strictObject({
    ...base,
    type: z.literal('Callout'),
    title: z.string().min(1).max(120).optional(),
    text: z.string().min(1).max(2000),
  }),

  /** 7. a grouped list, each item with a title, body, link and tone */
  z.strictObject({
    ...base,
    type: z.literal('List'),
    title: z.string().min(1).max(120).optional(),
    from: Identifier,
    itemTitle: ColumnName,
    itemBody: ColumnName.optional(),
    itemLink: ColumnName.optional(),
    itemTone: ColumnName.optional(),
    groupBy: ColumnName.optional(),
    emptyHint: z.string().min(1).max(200).optional(),
  }),

  /** 8-11. controls. A control carries only the parameter it names and a label. */
  z.strictObject({ ...base, type: z.literal('NumberInput'), param: Identifier, label: z.string().min(1).max(60) }),
  z.strictObject({ ...base, type: z.literal('SelectInput'), param: Identifier, label: z.string().min(1).max(60) }),
  z.strictObject({
    ...base,
    type: z.literal('TextInput'),
    param: Identifier,
    label: z.string().min(1).max(60),
    /** `true` shows one chip per value. This is the watchlist box. */
    list: z.boolean().default(false),
    placeholder: z.string().min(1).max(80).optional(),
  }),
  z.strictObject({
    ...base,
    type: z.literal('DateRangeInput'),
    fromParam: Identifier,
    toParam: Identifier,
    label: z.string().min(1).max(60),
  }),

  /** 12. re-run with the current settings */
  z.strictObject({ ...base, type: z.literal('RunButton'), label: z.string().min(1).max(40).default('Run') }),
] as const;

/**
 * One schema per element type. The validator reports against exactly one of these
 * rather than against the union, so an element with a valid `type` and one bad
 * property is not also told it should have been a different element.
 */
export const ELEMENT_SCHEMA = Object.fromEntries(
  ELEMENTS.map((schema) => {
    const shape = (schema as unknown as { _zod?: unknown; def?: { shape?: Record<string, unknown> } }).def?.shape
      ?? (schema as unknown as { innerType?: () => { def: { shape: Record<string, unknown> } } }).innerType?.().def.shape;
    const literal = (shape as { type?: { def?: { values?: string[] } } } | undefined)?.type?.def?.values?.[0];
    return [literal as string, schema];
  }),
) as Record<string, (typeof ELEMENTS)[number]>;

export const UiElement = z.discriminatedUnion('type', ELEMENTS as unknown as [z.ZodObject, z.ZodObject, ...z.ZodObject[]]);
export type UiElement = z.infer<typeof UiElement>;

/** A flat map of elements plus the id of the outermost one. A Section's children make it a tree. */
export const UiSpec = z.strictObject({
  root: ElementId,
  elements: boundedRecord(ElementId, UiElement, 60, 'screen elements'),
});
export type UiSpec = z.infer<typeof UiSpec>;

export const ELEMENT_TYPES = [
  'Section', 'Text', 'Metric', 'Table', 'Chart', 'Callout', 'List',
  'NumberInput', 'SelectInput', 'TextInput', 'DateRangeInput', 'RunButton',
] as const;
