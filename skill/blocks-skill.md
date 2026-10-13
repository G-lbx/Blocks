# Blocks application skill

Read only the sections you need for the current application.

## Contents

- SKILL.md
- application.schema.json
- examples/ex-01-daily-movers.json
- references/blocks.md
- references/data.md
- references/errors.md
- references/ops-finance.md
- references/ops-shaping.md
- references/ops-statistics.md
- references/ops-time-series.md
- references/screen-charts.md
- references/screen-controls.md
- references/screen-display.md
- references/screen-layout.md
- skill.json

## SKILL.md

---
name: building-blocks-applications
description: Builds financial applications for the Blocks platform. Use when someone asks for a financial tool, screen, report, alert, monitor or dashboard that should run on Blocks, for example "find today's biggest movers", "watch my bonds for redemption risk" or "summarise overnight announcements for my watchlist". Produces one JSON document that Blocks validates and runs.
---

# Building Blocks applications

## 1. What you produce

A Blocks application is **one JSON document**, not a program. It has six sections:

| Section | Holds |
|---|---|
| `meta` | name, a plain-language description, `spec_version`, an icon |
| `params` | the settings a person can change without rebuilding (a watchlist, a threshold) |
| `data` | what data the application needs: fields and filters only, **never data itself** |
| `compute` | calculation steps, each producing a named result |
| `triggers` | when it runs: by hand, on a schedule, around the market open or close, or as an alert |
| `ui` | what the screen shows, built from a fixed set of screen elements |

The platform reads the document and carries it out. Nothing is compiled or deployed. Set `meta.spec_version` to exactly `"1.0"`.

## 2. How to work

1. Decide what data the request needs. Read `references/data.md` for the available datasets and their exact field names.
2. Pick the calculation steps. Read the operation family files listed in section 9, **only the families you need**.
3. Pick the screen elements. Read the screen family files you need.
4. Write the whole document.
5. Check it with the validator (section 7). Fix exactly what each error names, and check again. Repeat until it passes.

Read a reference file instead of guessing. A guessed parameter name costs a whole check-and-fix round.

## 3. Rules

These rules are checked by the validator. Breaking one makes the document invalid.

- **Use only names that exist.** Every operation, screen element and property is listed in the reference files. There is nothing else. Do not invent one.
- **Data requirements describe data; they never contain it.** A requirement lists the fields it needs with their types. Name fields as the dataset names them, and give `semantic` (for example `security_code`, `trade_date`) so binding is automatic.
- **Filters name settings, never values.** A list of companies is a `params` entry with `"list": true`, and the filter points at it with `"param"`. A literal value in a filter cannot be written: the schema has no place for it.
- **Every step reads results that exist.** A step's `input` is a data requirement `key` or an earlier step `id`. There are no cycles.
- **Every screen element reads a step that exists**, through `from`. Every control names a declared setting through `param`.
- **Prefer, in this order:** a named operation → a formula (`derive`, `filter`) → a SQL step → a custom-code step. A named operation is checked, explained to the person and shown step by step. A SQL or code step that repeats a named operation produces a warning.
- **Keep it small.** Three to eight steps and four to ten screen elements make a good application. A bigger one is not a better one.
- **Include a manual trigger**, so the person can always run it by hand.
- **When the data does not exist, say so.** Do not invent a dataset or a field to make the request fit.

## 4. Writing for the person

The person using the application is not a programmer. `meta.description`, setting labels, element titles and empty-table hints are read by them.

- Short sentences. One idea per sentence. Ordinary words.
- Do not use these words in anything the person reads: `schema`, `JSON`, `document`, `field`, `parameter`, `dataset`, `query`, `SQL`, `validate`, `deploy`, `endpoint`, `API`, `operation`, `compute`, `trigger`, `component`, `expose`, `reference`, `cron`, `index`, `dataframe`, `pipeline`.
  Say "spreadsheet" not "dataset", "column" not "field", "setting" not "parameter", "check" not "validate".
- Explain a finance term the first time it appears, in the same sentence.
- `meta.description` is two or three sentences: what the application does, where its numbers come from, and when it runs.

## 5. The document skeleton

```json
{
  "meta": {"name":"Harbor Prices","description":"Review invented daily price changes.","spec_version":"1.0"}, // object: Name and describe the application and declare its specification version.
  "params": [{"key":"harbor_limit","label":"Rows to show","type":"number","default":10,"min":1,"max":50}], // array of object: Declare settings that controls and calculations can read when the application runs.
  "data": [{"key":"harbor_prices","grain":"daily","fields":[{"name":"harbor_price","type":"number","required":true}]}], // array of object: Declare required fields and optional windows or parameter filters without embedding data rows.
  "compute": [{"id":"harbor_positive","kind":"operation","op":"filter","input":"harbor_prices","params":{"where":"harbor_price > 0"}}], // array of object or object or object or object or object or object or object or object or object or object or object or object or object or object or object or object or object or object or object or object or object: Declare calculation steps whose ids name results available to later steps and the screen.
  "triggers": [{"kind":"manual"}], // array of object or object or object or object: Declare when the application runs, by hand, by schedule or around trading hours.
  "ui": {"root":"harbor_page","elements":{"harbor_page":{"type":"Section","children":["harbor_intro"]},"harbor_intro":{"type":"Text","text":"Invented price overview."}}} // object: Declare a flat map of screen elements and the root section whose children form the screen.
}
```

## 6. A complete example

The meta section names “Daily Movers”: Every trading day, show the companies on your list whose price moved the most.

The params section offers companies to watch, count a move as unusual above, how many to show.

The data section asks for daily closing prices for the companies on the list.

The compute section runs the calculations titled Work out each day's move, Keep only the unusual moves, Biggest movers first and counts the unusual moves.

The triggers section allows running by hand and thirty minutes after market close.

The ui section shows settings, the count of unusual moves and the Biggest movers table.

```json
{
  "$schema": "/api/spec/schema",
  "meta": {
    "name": "Daily Movers",
    "description": "Every trading day, show the companies on your list whose price moved the most.",
    "spec_version": "1.0",
    "icon": "chart-line",
    "provenance": { "created_by": "platform" }
  },
  "params": [
    { "key": "watchlist", "label": "Companies to watch", "type": "text", "list": true, "default": ["600000.SH", "000001.SZ"] },
    { "key": "move_threshold", "label": "Count a move as unusual above", "type": "number", "default": 3, "min": 0, "max": 50, "step": 0.5, "unit": "%" },
    { "key": "top_n", "label": "How many to show", "type": "number", "default": 10, "min": 1, "max": 50, "step": 1 }
  ],
  "data": [
    {
      "key": "prices",
      "purpose": "daily closing prices for the companies on the list",
      "grain": "daily",
      "datasetHint": "tushare:daily",
      "fields": [
        { "name": "code", "type": "text", "required": true, "semantic": "security_code" },
        { "name": "d", "type": "date", "required": true, "semantic": "trade_date" },
        { "name": "px", "type": "number", "required": true },
        { "name": "prev_px", "type": "number", "required": false }
      ],
      "window": { "field": "d", "lookbackDays": 30 },
      "filters": [{ "field": "code", "op": "in", "param": "watchlist" }]
    }
  ],
  "compute": [
    {
      "id": "with_change",
      "kind": "operation",
      "op": "derive",
      "input": "prices",
      "title": "Work out each day's move",
      "params": { "columns": { "pct_move": "(px - prev_px) / prev_px * 100" } }
    },
    {
      "id": "unusual",
      "kind": "operation",
      "op": "filter",
      "input": "with_change",
      "title": "Keep only the unusual moves",
      "key": true,
      "params": { "where": "abs(pct_move) >= $params.move_threshold" }
    },
    {
      "id": "movers",
      "kind": "operation",
      "op": "sort_limit",
      "input": "unusual",
      "title": "Biggest movers first",
      "key": true,
      "params": { "by": [{ "col": "pct_move", "dir": "desc" }], "limit": { "param": "top_n" } }
    },
    {
      "id": "mover_count",
      "kind": "operation",
      "op": "aggregate",
      "input": "unusual",
      "params": { "by": [], "metrics": [{ "fn": "count", "as": "n" }] }
    }
  ],
  "triggers": [
    { "kind": "manual" },
    { "kind": "market", "at": "close", "offsetMinutes": 30 }
  ],
  "ui": {
    "root": "page",
    "elements": {
      "page": { "type": "Section", "columns": 1, "children": ["controls", "headline", "table"] },
      "controls": { "type": "Section", "title": "Settings", "columns": 3, "children": ["w", "t", "n", "run"] },
      "w": { "type": "TextInput", "param": "watchlist", "label": "Companies", "list": true },
      "t": { "type": "NumberInput", "param": "move_threshold", "label": "Unusual above (%)" },
      "n": { "type": "NumberInput", "param": "top_n", "label": "How many to show" },
      "run": { "type": "RunButton", "label": "Run" },
      "headline": { "type": "Metric", "label": "Companies with an unusual move", "from": "mover_count", "value": "n", "format": "integer" },
      "table": {
        "type": "Table",
        "title": "Biggest movers",
        "from": "movers",
        "columns": [
          { "col": "code", "label": "Company", "format": "text" },
          { "col": "d", "label": "Date", "format": "date" },
          { "col": "px", "label": "Close", "format": "money" },
          { "col": "pct_move", "label": "Move", "format": "percent" }
        ],
        "emptyHint": "No company on your list moved more than the threshold."
      }
    }
  }
}
```

## 7. Checking your work

The validator is the authority. Run it on your document:

```
npm run validate -- app.json
```

or send the document to `POST /api/validate` on a running Blocks server. It answers with a report: `valid`, and a list of `errors` and `warnings`. Each error has a `pointer` (where in the document), a `code`, a `message`, and a `hint` saying how to fix it. **Follow the hint.**

The validator checks in stages: first the shape of the document, then the names it refers to, then formulas and limits. It stops at the first stage that fails. So fixing every reported error can reveal new ones from the next stage. Expect more than one round; that is normal.

`application.schema.json` (JSON Schema, draft 2020-12) checks structure and types only. The validator also checks references, formulas, SQL and limits. A document that passes the schema can still fail the validator.

### A repair, start to finish

Three broken fragments:

```json
{
  "Table": {
    "columns": [
      {
        "col": "code",
        "format": "text",
        "label": "Company"
      },
      {
        "col": "d",
        "format": "date",
        "label": "Date"
      },
      {
        "col": "px",
        "format": "money",
        "label": "Close"
      },
      {
        "col": "pct_move",
        "format": "percent",
        "label": "Move"
      }
    ],
    "emptyHint": "No company on your list moved more than the threshold.",
    "from": "moverz",
    "title": "Biggest movers",
    "type": "Table"
  },
  "filter": {
    "id": "unusual",
    "input": "with_change",
    "key": true,
    "kind": "operation",
    "op": "filter",
    "params": {
      "where": "abs(pct_move) >= $params.move_treshold"
    },
    "title": "Keep only the unusual moves"
  },
  "step": {
    "id": "movers",
    "input": "unusual",
    "key": true,
    "kind": "operation",
    "op": "top_n",
    "params": {
      "by": [
        {
          "col": "pct_move",
          "dir": "desc"
        }
      ],
      "limit": {
        "param": "top_n"
      }
    },
    "title": "Biggest movers first"
  }
}
```


Actual errors from the first check:

```json
[
  {
    "code": "E_SCHEMA_ENUM",
    "hint": "Use one of: filter, derive, join, aggregate, sort_limit, window, lag_change, rank, zscore, resample, pivot, describe, correlate, regress, adjust_price, irr, factor.",
    "message": "A step of kind \"operation\" needs a supported operation name.",
    "pointer": "/compute/2/op"
  }
]
```


Fix 1: change `top_n` back to `sort_limit`.

Actual errors after fixing the step name:

```json
[
  {
    "code": "E_REF_UNKNOWN_PARAM",
    "hint": "Did you mean \"move_threshold\"?",
    "message": "The formula uses a setting called \"move_treshold\", which is not declared.",
    "pointer": "/compute/1/params/where"
  },
  {
    "code": "E_REF_UNKNOWN_RELATION",
    "hint": "Did you mean \"movers\"?",
    "message": "Element \"table\" shows a table called \"moverz\", which nothing produces.",
    "pointer": "/ui/elements/table/from"
  }
]
```


Fix 2: change `$params.move_treshold` back to `$params.move_threshold`.

Fix 3: change the Table's `from` from `moverz` back to `movers`.

Checked again: valid

## 8. Importing and running

Save the document as `app.json`. In Blocks, open **My Apps → Import an application** and choose the file. Blocks checks it, then asks the person to connect any data it needs (a dataset from the catalogue, or a spreadsheet they upload). A requirement waiting to be connected is normal, not an error. Then press **Run**.

## 9. Where to read more

Read only the file that answers your question. Each file starts with its own contents list.

| File | Read it when | Contains |
| --- | --- | --- |
| [references/ops-shaping.md](references/ops-shaping.md) | You need shaping calculations | aggregate, derive, filter, join, pivot, sort_limit |
| [references/ops-time-series.md](references/ops-time-series.md) | You need time series calculations | adjust_price, lag_change, resample, window |
| [references/ops-statistics.md](references/ops-statistics.md) | You need statistics calculations | correlate, describe, rank, regress, zscore |
| [references/ops-finance.md](references/ops-finance.md) | You need finance calculations | ai, factor, irr |
| [references/screen-display.md](references/screen-display.md) | You need display on screen | Callout, List, Metric, Table, Text |
| [references/screen-charts.md](references/screen-charts.md) | You need charts on screen | Chart |
| [references/screen-controls.md](references/screen-controls.md) | You need controls on screen | DateRangeInput, NumberInput, RunButton, SelectInput, TextInput |
| [references/screen-layout.md](references/screen-layout.md) | You need layout on screen | Section |
| [references/blocks.md](references/blocks.md) | You need application sections or special step kinds | meta, params, data, triggers, sql, expression, ai, code, alert, manual, market, schedule |
| [references/data.md](references/data.md) | You need available tables or spreadsheet uploads | tushare:adj_factor, tushare:balancesheet, tushare:cashflow, tushare:cb_basic, tushare:cb_daily, tushare:cb_price_chg, tushare:cb_redeem, tushare:cn_cpi, tushare:cn_lpr, tushare:daily, tushare:daily_basic, tushare:disclosure, tushare:dividend, tushare:etf_basic, tushare:etf_fund_daily, tushare:etf_index, tushare:etf_share, tushare:factor_list, tushare:fina_indicator, tushare:fund_basic, tushare:fund_nav, tushare:fund_portfolio, tushare:income, tushare:index_daily, tushare:index_member, tushare:limit_list_d, tushare:limit_list_d_down, tushare:margin, tushare:moneyflow_hsgt, tushare:new_share, tushare:pledge_stat, tushare:sge_daily, tushare:stk_managers, tushare:stock_basic, tushare:top10_holders, tushare:trade_cal, tushare:yc_cb |
| [references/errors.md](references/errors.md) | A check reports an error or warning | E_BAD_CRON, E_BAD_EXPRESSION, E_BAD_SQL, E_CYCLE, E_ELEMENT_CYCLE, E_LIMIT_AI_STEPS, E_LIMIT_CODE_STEPS, E_LIMIT_ELEMENTS, E_LIMIT_NESTING, E_LIMIT_STEPS, E_NO_TRIGGER, E_PARSE_EMPTY, E_PARSE_JSON, E_PARSE_NOT_OBJECT, E_REF_DUPLICATE_NAME, E_REF_UNKNOWN_ELEMENT, E_REF_UNKNOWN_PARAM, E_REF_UNKNOWN_RELATION, E_REF_UNKNOWN_ROOT, E_SCHEMA_CUSTOM, E_SCHEMA_ENUM, E_SCHEMA_PATTERN, E_SCHEMA_RANGE, E_SCHEMA_REQUIRED, E_SCHEMA_SPEC_VERSION, E_SCHEMA_TYPE, E_SCHEMA_UNION, E_SCHEMA_UNKNOWN_KEY, E_SELF_REFERENCE, W_CODE_COULD_BE_OPERATION, W_DEAD_CONTROL, W_NO_MANUAL_TRIGGER, W_ORPHAN_ELEMENT, W_SHORT_HISTORY, W_SQL_COULD_BE_OPERATION, W_SURROUNDING_TEXT, W_UNKNOWN_ICON, W_UNUSED_DATA, W_UNUSED_PARAM, W_UNUSED_STEP |

## 10. The five things that most often go wrong

1. **A field name that is not in the dataset.** Copy names from `references/data.md`.
2. **A parameter name guessed instead of read.** Open the family file for that operation.
3. **A screen element reading a step that does not exist,** often after a step was renamed. Check every `from`.
4. **A control whose setting is never used.** The validator warns: the control would do nothing.
5. **A literal value where a setting is expected.** Put the value in `params` and point at it.

## application.schema.json

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "additionalProperties": false,
  "properties": {
    "$schema": {
      "maxLength": 200,
      "minLength": 1,
      "type": "string"
    },
    "compute": {
      "items": {
        "anyOf": [
          {
            "oneOf": [
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "filter",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "where": {
                        "maxLength": 2000,
                        "minLength": 1,
                        "type": "string"
                      }
                    },
                    "required": [
                      "where"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "derive",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "columns": {
                        "additionalProperties": {
                          "maxLength": 2000,
                          "minLength": 1,
                          "type": "string"
                        },
                        "propertyNames": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "type": "object"
                      }
                    },
                    "required": [
                      "columns"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "join",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "asof_on": {
                        "items": false,
                        "maxItems": 2,
                        "minItems": 2,
                        "prefixItems": [
                          {
                            "maxLength": 128,
                            "minLength": 1,
                            "type": "string"
                          },
                          {
                            "maxLength": 128,
                            "minLength": 1,
                            "type": "string"
                          }
                        ],
                        "type": "array"
                      },
                      "direction": {
                        "enum": [
                          "backward",
                          "forward",
                          "nearest"
                        ],
                        "type": "string"
                      },
                      "how": {
                        "enum": [
                          "inner",
                          "left",
                          "asof"
                        ],
                        "type": "string"
                      },
                      "on": {
                        "items": {
                          "items": false,
                          "maxItems": 2,
                          "minItems": 2,
                          "prefixItems": [
                            {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            }
                          ],
                          "type": "array"
                        },
                        "maxItems": 8,
                        "minItems": 1,
                        "type": "array"
                      },
                      "right": {
                        "pattern": "^[a-z][a-z0-9_]{0,39}$",
                        "type": "string"
                      }
                    },
                    "required": [
                      "right",
                      "on",
                      "how"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "aggregate",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "by": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 8,
                        "type": "array"
                      },
                      "metrics": {
                        "items": {
                          "additionalProperties": false,
                          "properties": {
                            "as": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "fn": {
                              "enum": [
                                "sum",
                                "mean",
                                "median",
                                "min",
                                "max",
                                "count",
                                "count_distinct",
                                "stddev",
                                "var",
                                "quantile"
                              ],
                              "type": "string"
                            },
                            "of": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "p": {
                              "maximum": 1,
                              "minimum": 0,
                              "type": "number"
                            }
                          },
                          "required": [
                            "fn",
                            "as"
                          ],
                          "type": "object"
                        },
                        "maxItems": 32,
                        "minItems": 1,
                        "type": "array"
                      }
                    },
                    "required": [
                      "by",
                      "metrics"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "sort_limit",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "by": {
                        "items": {
                          "additionalProperties": false,
                          "properties": {
                            "col": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "dir": {
                              "enum": [
                                "asc",
                                "desc"
                              ],
                              "type": "string"
                            }
                          },
                          "required": [
                            "col",
                            "dir"
                          ],
                          "type": "object"
                        },
                        "maxItems": 8,
                        "minItems": 1,
                        "type": "array"
                      },
                      "limit": {
                        "anyOf": [
                          {
                            "maximum": 200000,
                            "minimum": 1,
                            "type": "integer"
                          },
                          {
                            "additionalProperties": false,
                            "properties": {
                              "param": {
                                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                                "type": "string"
                              }
                            },
                            "required": [
                              "param"
                            ],
                            "type": "object"
                          }
                        ]
                      },
                      "offset": {
                        "anyOf": [
                          {
                            "maximum": 200000,
                            "minimum": 0,
                            "type": "integer"
                          },
                          {
                            "additionalProperties": false,
                            "properties": {
                              "param": {
                                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                                "type": "string"
                              }
                            },
                            "required": [
                              "param"
                            ],
                            "type": "object"
                          }
                        ]
                      }
                    },
                    "required": [
                      "by"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "window",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "as": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "fn": {
                        "enum": [
                          "sum",
                          "mean",
                          "min",
                          "max",
                          "count",
                          "stddev",
                          "first",
                          "last"
                        ],
                        "type": "string"
                      },
                      "frame": {
                        "additionalProperties": false,
                        "properties": {
                          "following": {
                            "anyOf": [
                              {
                                "maximum": 100000,
                                "minimum": 0,
                                "type": "integer"
                              },
                              {
                                "additionalProperties": false,
                                "properties": {
                                  "param": {
                                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "param"
                                ],
                                "type": "object"
                              }
                            ]
                          },
                          "kind": {
                            "enum": [
                              "rows",
                              "range"
                            ],
                            "type": "string"
                          },
                          "preceding": {
                            "anyOf": [
                              {
                                "maximum": 100000,
                                "minimum": 0,
                                "type": "integer"
                              },
                              {
                                "additionalProperties": false,
                                "properties": {
                                  "param": {
                                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                                    "type": "string"
                                  }
                                },
                                "required": [
                                  "param"
                                ],
                                "type": "object"
                              }
                            ]
                          }
                        },
                        "required": [
                          "kind",
                          "preceding",
                          "following"
                        ],
                        "type": "object"
                      },
                      "of": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "order_by": {
                        "items": {
                          "additionalProperties": false,
                          "properties": {
                            "col": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "dir": {
                              "enum": [
                                "asc",
                                "desc"
                              ],
                              "type": "string"
                            }
                          },
                          "required": [
                            "col",
                            "dir"
                          ],
                          "type": "object"
                        },
                        "maxItems": 8,
                        "minItems": 1,
                        "type": "array"
                      },
                      "partition_by": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "type": "array"
                      }
                    },
                    "required": [
                      "fn",
                      "of",
                      "order_by",
                      "frame",
                      "as"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "lag_change",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "as": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "mode": {
                        "enum": [
                          "diff",
                          "pct",
                          "log"
                        ],
                        "type": "string"
                      },
                      "of": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "order_by": {
                        "items": {
                          "additionalProperties": false,
                          "properties": {
                            "col": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "dir": {
                              "enum": [
                                "asc",
                                "desc"
                              ],
                              "type": "string"
                            }
                          },
                          "required": [
                            "col",
                            "dir"
                          ],
                          "type": "object"
                        },
                        "maxItems": 8,
                        "minItems": 1,
                        "type": "array"
                      },
                      "partition_by": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "type": "array"
                      },
                      "periods": {
                        "anyOf": [
                          {
                            "maximum": 10000,
                            "minimum": 1,
                            "type": "integer"
                          },
                          {
                            "additionalProperties": false,
                            "properties": {
                              "param": {
                                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                                "type": "string"
                              }
                            },
                            "required": [
                              "param"
                            ],
                            "type": "object"
                          }
                        ]
                      }
                    },
                    "required": [
                      "of",
                      "periods",
                      "mode",
                      "order_by",
                      "as"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "rank",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "as": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "by": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "direction": {
                        "enum": [
                          "asc",
                          "desc"
                        ],
                        "type": "string"
                      },
                      "method": {
                        "enum": [
                          "rank",
                          "dense",
                          "row_number",
                          "percentile"
                        ],
                        "type": "string"
                      },
                      "within": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "type": "array"
                      }
                    },
                    "required": [
                      "by",
                      "direction",
                      "method",
                      "as"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "zscore",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "as": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "of": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "order_by": {
                        "items": {
                          "additionalProperties": false,
                          "properties": {
                            "col": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "dir": {
                              "enum": [
                                "asc",
                                "desc"
                              ],
                              "type": "string"
                            }
                          },
                          "required": [
                            "col",
                            "dir"
                          ],
                          "type": "object"
                        },
                        "maxItems": 8,
                        "minItems": 1,
                        "type": "array"
                      },
                      "window": {
                        "anyOf": [
                          {
                            "maximum": 100000,
                            "minimum": 2,
                            "type": "integer"
                          },
                          {
                            "additionalProperties": false,
                            "properties": {
                              "param": {
                                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                                "type": "string"
                              }
                            },
                            "required": [
                              "param"
                            ],
                            "type": "object"
                          }
                        ]
                      },
                      "within": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "type": "array"
                      }
                    },
                    "required": [
                      "of",
                      "as"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "resample",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "by": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "type": "array"
                      },
                      "date_col": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "metrics": {
                        "items": {
                          "additionalProperties": false,
                          "properties": {
                            "as": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "fn": {
                              "enum": [
                                "sum",
                                "mean",
                                "median",
                                "min",
                                "max",
                                "count",
                                "count_distinct",
                                "stddev",
                                "var",
                                "quantile"
                              ],
                              "type": "string"
                            },
                            "of": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "p": {
                              "maximum": 1,
                              "minimum": 0,
                              "type": "number"
                            }
                          },
                          "required": [
                            "fn",
                            "as"
                          ],
                          "type": "object"
                        },
                        "maxItems": 32,
                        "minItems": 1,
                        "type": "array"
                      },
                      "to": {
                        "enum": [
                          "week",
                          "month",
                          "quarter",
                          "year"
                        ],
                        "type": "string"
                      }
                    },
                    "required": [
                      "date_col",
                      "to",
                      "metrics"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "pivot",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "agg": {
                        "enum": [
                          "sum",
                          "mean",
                          "median",
                          "min",
                          "max",
                          "count",
                          "count_distinct",
                          "stddev",
                          "var",
                          "quantile"
                        ],
                        "type": "string"
                      },
                      "index": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "minItems": 1,
                        "type": "array"
                      },
                      "on": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "values": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      }
                    },
                    "required": [
                      "index",
                      "on",
                      "values",
                      "agg"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "describe",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "columns": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 64,
                        "type": "array"
                      }
                    },
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "correlate",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "columns": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 32,
                        "minItems": 2,
                        "type": "array"
                      },
                      "method": {
                        "enum": [
                          "pearson",
                          "spearman"
                        ],
                        "type": "string"
                      },
                      "min_periods": {
                        "maximum": 100000,
                        "minimum": 2,
                        "type": "integer"
                      }
                    },
                    "required": [
                      "columns",
                      "method"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "regress",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "by": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 4,
                        "type": "array"
                      },
                      "x": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 16,
                        "minItems": 1,
                        "type": "array"
                      },
                      "y": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      }
                    },
                    "required": [
                      "y",
                      "x"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "adjust_price",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "base_date": {
                        "pattern": "^\\d{4}-\\d{2}-\\d{2}$",
                        "type": "string"
                      },
                      "date": {
                        "items": false,
                        "maxItems": 2,
                        "minItems": 2,
                        "prefixItems": [
                          {
                            "maxLength": 128,
                            "minLength": 1,
                            "type": "string"
                          },
                          {
                            "maxLength": 128,
                            "minLength": 1,
                            "type": "string"
                          }
                        ],
                        "type": "array"
                      },
                      "factor_col": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "factor_table": {
                        "pattern": "^[a-z][a-z0-9_]{0,39}$",
                        "type": "string"
                      },
                      "key": {
                        "items": false,
                        "maxItems": 2,
                        "minItems": 2,
                        "prefixItems": [
                          {
                            "maxLength": 128,
                            "minLength": 1,
                            "type": "string"
                          },
                          {
                            "maxLength": 128,
                            "minLength": 1,
                            "type": "string"
                          }
                        ],
                        "type": "array"
                      },
                      "mode": {
                        "enum": [
                          "forward",
                          "backward"
                        ],
                        "type": "string"
                      },
                      "price_cols": {
                        "items": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "maxItems": 8,
                        "minItems": 1,
                        "type": "array"
                      }
                    },
                    "required": [
                      "price_cols",
                      "factor_table",
                      "key",
                      "date",
                      "factor_col",
                      "mode"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "irr",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "amount_col": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "date_col": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "guess": {
                        "type": "number"
                      },
                      "max_iter": {
                        "default": 100,
                        "maximum": 100,
                        "minimum": 1,
                        "type": "integer"
                      }
                    },
                    "required": [
                      "amount_col",
                      "date_col"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "id": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "input": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "key": {
                    "type": "boolean"
                  },
                  "kind": {
                    "const": "operation",
                    "type": "string"
                  },
                  "op": {
                    "const": "factor",
                    "type": "string"
                  },
                  "params": {
                    "additionalProperties": false,
                    "properties": {
                      "as_of": {
                        "pattern": "^\\d{4}-\\d{2}-\\d{2}$",
                        "type": "string"
                      },
                      "factor": {
                        "maxLength": 60,
                        "minLength": 1,
                        "type": "string"
                      },
                      "universe": {
                        "pattern": "^[a-z][a-z0-9_]{0,39}$",
                        "type": "string"
                      }
                    },
                    "required": [
                      "factor"
                    ],
                    "type": "object"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "id",
                  "kind",
                  "op",
                  "input",
                  "params"
                ],
                "type": "object"
              }
            ]
          },
          {
            "additionalProperties": false,
            "properties": {
              "id": {
                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                "type": "string"
              },
              "input": {
                "items": {
                  "pattern": "^[a-z][a-z0-9_]{0,39}$",
                  "type": "string"
                },
                "maxItems": 8,
                "type": "array"
              },
              "key": {
                "type": "boolean"
              },
              "kind": {
                "const": "sql",
                "type": "string"
              },
              "sql": {
                "maxLength": 20000,
                "minLength": 1,
                "type": "string"
              },
              "title": {
                "maxLength": 120,
                "minLength": 1,
                "type": "string"
              }
            },
            "required": [
              "id",
              "kind",
              "sql"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "expr": {
                "maxLength": 2000,
                "minLength": 1,
                "type": "string"
              },
              "id": {
                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                "type": "string"
              },
              "input": {
                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                "type": "string"
              },
              "key": {
                "type": "boolean"
              },
              "kind": {
                "const": "expression",
                "type": "string"
              },
              "title": {
                "maxLength": 120,
                "minLength": 1,
                "type": "string"
              }
            },
            "required": [
              "id",
              "kind",
              "expr"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "id": {
                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                "type": "string"
              },
              "input": {
                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                "type": "string"
              },
              "key": {
                "type": "boolean"
              },
              "kind": {
                "const": "ai",
                "type": "string"
              },
              "params": {
                "additionalProperties": false,
                "properties": {
                  "instructions": {
                    "maxLength": 4000,
                    "minLength": 1,
                    "type": "string"
                  },
                  "max_input_chars": {
                    "default": 20000,
                    "maximum": 60000,
                    "minimum": 100,
                    "type": "integer"
                  },
                  "max_rows": {
                    "anyOf": [
                      {
                        "maximum": 200,
                        "minimum": 1,
                        "type": "integer"
                      },
                      {
                        "additionalProperties": false,
                        "properties": {
                          "param": {
                            "pattern": "^[a-z][a-z0-9_]{0,39}$",
                            "type": "string"
                          }
                        },
                        "required": [
                          "param"
                        ],
                        "type": "object"
                      }
                    ],
                    "default": 50
                  },
                  "mode": {
                    "enum": [
                      "whole",
                      "per_row"
                    ],
                    "type": "string"
                  },
                  "on_error": {
                    "default": "null",
                    "enum": [
                      "null",
                      "fail"
                    ],
                    "type": "string"
                  },
                  "output": {
                    "oneOf": [
                      {
                        "additionalProperties": false,
                        "properties": {
                          "kind": {
                            "const": "text",
                            "type": "string"
                          }
                        },
                        "required": [
                          "kind"
                        ],
                        "type": "object"
                      },
                      {
                        "additionalProperties": false,
                        "properties": {
                          "kind": {
                            "const": "enum",
                            "type": "string"
                          },
                          "values": {
                            "items": {
                              "minLength": 1,
                              "type": "string"
                            },
                            "maxItems": 32,
                            "minItems": 2,
                            "type": "array"
                          }
                        },
                        "required": [
                          "kind",
                          "values"
                        ],
                        "type": "object"
                      },
                      {
                        "additionalProperties": false,
                        "properties": {
                          "fields": {
                            "additionalProperties": {
                              "enum": [
                                "string",
                                "number",
                                "boolean"
                              ],
                              "type": "string"
                            },
                            "propertyNames": {
                              "maxLength": 128,
                              "minLength": 1,
                              "type": "string"
                            },
                            "type": "object"
                          },
                          "kind": {
                            "const": "object",
                            "type": "string"
                          }
                        },
                        "required": [
                          "kind",
                          "fields"
                        ],
                        "type": "object"
                      }
                    ]
                  }
                },
                "required": [
                  "mode",
                  "instructions",
                  "output"
                ],
                "type": "object"
              },
              "title": {
                "maxLength": 120,
                "minLength": 1,
                "type": "string"
              }
            },
            "required": [
              "id",
              "kind",
              "input",
              "params"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "body": {
                "maxLength": 40000,
                "minLength": 1,
                "type": "string"
              },
              "carry_state": {
                "default": false,
                "type": "boolean"
              },
              "id": {
                "pattern": "^[a-z][a-z0-9_]{0,39}$",
                "type": "string"
              },
              "input": {
                "items": {
                  "pattern": "^[a-z][a-z0-9_]{0,39}$",
                  "type": "string"
                },
                "maxItems": 3,
                "minItems": 1,
                "type": "array"
              },
              "key": {
                "type": "boolean"
              },
              "kind": {
                "const": "code",
                "type": "string"
              },
              "output": {
                "additionalProperties": false,
                "properties": {
                  "columns": {
                    "items": {
                      "additionalProperties": false,
                      "properties": {
                        "name": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "type": {
                          "enum": [
                            "text",
                            "number",
                            "date",
                            "boolean"
                          ],
                          "type": "string"
                        }
                      },
                      "required": [
                        "name",
                        "type"
                      ],
                      "type": "object"
                    },
                    "maxItems": 64,
                    "minItems": 1,
                    "type": "array"
                  }
                },
                "required": [
                  "columns"
                ],
                "type": "object"
              },
              "title": {
                "maxLength": 120,
                "minLength": 1,
                "type": "string"
              }
            },
            "required": [
              "id",
              "kind",
              "input",
              "output",
              "body"
            ],
            "type": "object"
          }
        ]
      },
      "maxItems": 60,
      "type": "array"
    },
    "data": {
      "items": {
        "additionalProperties": false,
        "properties": {
          "datasetHint": {
            "maxLength": 100,
            "minLength": 1,
            "type": "string"
          },
          "fields": {
            "items": {
              "additionalProperties": false,
              "properties": {
                "name": {
                  "maxLength": 128,
                  "minLength": 1,
                  "type": "string"
                },
                "required": {
                  "type": "boolean"
                },
                "semantic": {
                  "maxLength": 40,
                  "minLength": 1,
                  "type": "string"
                },
                "type": {
                  "enum": [
                    "text",
                    "number",
                    "date",
                    "boolean"
                  ],
                  "type": "string"
                }
              },
              "required": [
                "name",
                "type",
                "required"
              ],
              "type": "object"
            },
            "maxItems": 100,
            "minItems": 1,
            "type": "array"
          },
          "filters": {
            "items": {
              "additionalProperties": false,
              "properties": {
                "field": {
                  "maxLength": 128,
                  "minLength": 1,
                  "type": "string"
                },
                "op": {
                  "enum": [
                    "eq",
                    "neq",
                    "gt",
                    "gte",
                    "lt",
                    "lte",
                    "in",
                    "not_in",
                    "contains"
                  ],
                  "type": "string"
                },
                "param": {
                  "pattern": "^[a-z][a-z0-9_]{0,39}$",
                  "type": "string"
                }
              },
              "required": [
                "field",
                "op",
                "param"
              ],
              "type": "object"
            },
            "maxItems": 20,
            "type": "array"
          },
          "grain": {
            "enum": [
              "daily",
              "weekly",
              "monthly",
              "quarterly",
              "yearly",
              "snapshot"
            ],
            "type": "string"
          },
          "key": {
            "pattern": "^[a-z][a-z0-9_]{0,39}$",
            "type": "string"
          },
          "purpose": {
            "maxLength": 200,
            "minLength": 1,
            "type": "string"
          },
          "window": {
            "additionalProperties": false,
            "properties": {
              "field": {
                "maxLength": 128,
                "minLength": 1,
                "type": "string"
              },
              "lookbackDays": {
                "exclusiveMinimum": 0,
                "maximum": 3650,
                "type": "integer"
              }
            },
            "required": [
              "field",
              "lookbackDays"
            ],
            "type": "object"
          }
        },
        "required": [
          "key",
          "fields"
        ],
        "type": "object"
      },
      "maxItems": 12,
      "type": "array"
    },
    "meta": {
      "additionalProperties": false,
      "properties": {
        "description": {
          "maxLength": 400,
          "minLength": 1,
          "type": "string"
        },
        "icon": {
          "maxLength": 40,
          "minLength": 1,
          "type": "string"
        },
        "name": {
          "maxLength": 80,
          "minLength": 1,
          "type": "string"
        },
        "provenance": {
          "additionalProperties": false,
          "properties": {
            "created_by": {
              "enum": [
                "platform",
                "external"
              ],
              "type": "string"
            },
            "imported_at": {
              "maxLength": 40,
              "minLength": 1,
              "type": "string"
            },
            "model": {
              "maxLength": 120,
              "minLength": 1,
              "type": "string"
            },
            "tool": {
              "maxLength": 120,
              "minLength": 1,
              "type": "string"
            }
          },
          "required": [
            "created_by"
          ],
          "type": "object"
        },
        "spec_version": {
          "maxLength": 16,
          "minLength": 1,
          "type": "string"
        },
        "theme": {
          "enum": [
            "daylight",
            "night",
            "paper",
            "desk"
          ],
          "type": "string"
        },
        "updated_at": {
          "maxLength": 40,
          "minLength": 1,
          "type": "string"
        }
      },
      "required": [
        "name",
        "description",
        "spec_version"
      ],
      "type": "object"
    },
    "params": {
      "items": {
        "additionalProperties": false,
        "properties": {
          "default": {
            "anyOf": [
              {
                "anyOf": [
                  {
                    "maxLength": 500,
                    "type": "string"
                  },
                  {
                    "type": "number"
                  },
                  {
                    "type": "boolean"
                  }
                ]
              },
              {
                "items": {
                  "maxLength": 500,
                  "type": "string"
                },
                "maxItems": 500,
                "type": "array"
              }
            ]
          },
          "key": {
            "pattern": "^[a-z][a-z0-9_]{0,39}$",
            "type": "string"
          },
          "label": {
            "maxLength": 80,
            "minLength": 1,
            "type": "string"
          },
          "list": {
            "type": "boolean"
          },
          "max": {
            "type": "number"
          },
          "min": {
            "type": "number"
          },
          "options": {
            "items": {
              "additionalProperties": false,
              "properties": {
                "label": {
                  "maxLength": 200,
                  "minLength": 1,
                  "type": "string"
                },
                "value": {
                  "maxLength": 200,
                  "minLength": 1,
                  "type": "string"
                }
              },
              "required": [
                "value",
                "label"
              ],
              "type": "object"
            },
            "maxItems": 100,
            "minItems": 1,
            "type": "array"
          },
          "step": {
            "exclusiveMinimum": 0,
            "type": "number"
          },
          "type": {
            "enum": [
              "text",
              "number",
              "date",
              "boolean"
            ],
            "type": "string"
          },
          "unit": {
            "maxLength": 16,
            "minLength": 1,
            "type": "string"
          }
        },
        "required": [
          "key",
          "label",
          "type"
        ],
        "type": "object"
      },
      "maxItems": 40,
      "type": "array"
    },
    "triggers": {
      "items": {
        "oneOf": [
          {
            "additionalProperties": false,
            "properties": {
              "kind": {
                "const": "manual",
                "type": "string"
              }
            },
            "required": [
              "kind"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "cron": {
                "pattern": "^\\s*\\S+(\\s+\\S+){4}\\s*$",
                "type": "string"
              },
              "kind": {
                "const": "schedule",
                "type": "string"
              },
              "tz": {
                "default": "Asia/Shanghai",
                "maxLength": 64,
                "minLength": 1,
                "type": "string"
              }
            },
            "required": [
              "kind",
              "cron"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "at": {
                "enum": [
                  "open",
                  "close"
                ],
                "type": "string"
              },
              "calendar": {
                "const": "SSE",
                "default": "SSE",
                "type": "string"
              },
              "kind": {
                "const": "market",
                "type": "string"
              },
              "offsetMinutes": {
                "default": 0,
                "maximum": 240,
                "minimum": -240,
                "type": "integer"
              }
            },
            "required": [
              "kind",
              "at"
            ],
            "type": "object"
          },
          {
            "additionalProperties": false,
            "properties": {
              "condition": {
                "maxLength": 2000,
                "minLength": 1,
                "type": "string"
              },
              "cron": {
                "pattern": "^\\s*\\S+(\\s+\\S+){4}\\s*$",
                "type": "string"
              },
              "kind": {
                "const": "alert",
                "type": "string"
              },
              "tz": {
                "default": "Asia/Shanghai",
                "maxLength": 64,
                "minLength": 1,
                "type": "string"
              }
            },
            "required": [
              "kind",
              "cron",
              "condition"
            ],
            "type": "object"
          }
        ]
      },
      "maxItems": 8,
      "minItems": 1,
      "type": "array"
    },
    "ui": {
      "additionalProperties": false,
      "properties": {
        "elements": {
          "additionalProperties": {
            "oneOf": [
              {
                "additionalProperties": false,
                "properties": {
                  "children": {
                    "items": {
                      "pattern": "^[a-z][a-z0-9_]{0,39}$",
                      "type": "string"
                    },
                    "maxItems": 32,
                    "type": "array"
                  },
                  "columns": {
                    "anyOf": [
                      {
                        "const": 1,
                        "type": "number"
                      },
                      {
                        "const": 2,
                        "type": "number"
                      },
                      {
                        "const": 3,
                        "type": "number"
                      }
                    ],
                    "default": 1
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "Section",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "children"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "emphasis": {
                    "default": "body",
                    "enum": [
                      "heading",
                      "body",
                      "caption"
                    ],
                    "type": "string"
                  },
                  "text": {
                    "maxLength": 4000,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "Text",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "text"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "change": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "format": {
                    "default": "number",
                    "enum": [
                      "number",
                      "money",
                      "percent",
                      "integer"
                    ],
                    "type": "string"
                  },
                  "from": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "label": {
                    "maxLength": 60,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "Metric",
                    "type": "string"
                  },
                  "unit": {
                    "maxLength": 16,
                    "minLength": 1,
                    "type": "string"
                  },
                  "value": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "label",
                  "from",
                  "value"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "columns": {
                    "items": {
                      "additionalProperties": false,
                      "properties": {
                        "col": {
                          "maxLength": 128,
                          "minLength": 1,
                          "type": "string"
                        },
                        "format": {
                          "enum": [
                            "text",
                            "number",
                            "money",
                            "percent",
                            "date",
                            "integer"
                          ],
                          "type": "string"
                        },
                        "label": {
                          "maxLength": 60,
                          "minLength": 1,
                          "type": "string"
                        }
                      },
                      "required": [
                        "col"
                      ],
                      "type": "object"
                    },
                    "maxItems": 40,
                    "minItems": 1,
                    "type": "array"
                  },
                  "emptyHint": {
                    "maxLength": 200,
                    "minLength": 1,
                    "type": "string"
                  },
                  "from": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "pageSize": {
                    "default": 25,
                    "maximum": 200,
                    "minimum": 5,
                    "type": "integer"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "Table",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "from",
                  "columns"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "chart": {
                    "enum": [
                      "line",
                      "bar",
                      "candlestick",
                      "heatmap"
                    ],
                    "type": "string"
                  },
                  "from": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "heat": {
                    "additionalProperties": false,
                    "properties": {
                      "value": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "y": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      }
                    },
                    "required": [
                      "y",
                      "value"
                    ],
                    "type": "object"
                  },
                  "ohlc": {
                    "additionalProperties": false,
                    "properties": {
                      "close": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "high": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "low": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      },
                      "open": {
                        "maxLength": 128,
                        "minLength": 1,
                        "type": "string"
                      }
                    },
                    "required": [
                      "open",
                      "high",
                      "low",
                      "close"
                    ],
                    "type": "object"
                  },
                  "stacked": {
                    "type": "boolean"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "Chart",
                    "type": "string"
                  },
                  "x": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "y": {
                    "items": {
                      "maxLength": 128,
                      "minLength": 1,
                      "type": "string"
                    },
                    "maxItems": 8,
                    "type": "array"
                  }
                },
                "required": [
                  "type",
                  "chart",
                  "from",
                  "x"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "text": {
                    "maxLength": 2000,
                    "minLength": 1,
                    "type": "string"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "Callout",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "text"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "emptyHint": {
                    "maxLength": 200,
                    "minLength": 1,
                    "type": "string"
                  },
                  "from": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "groupBy": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "itemBody": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "itemLink": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "itemTitle": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "itemTone": {
                    "maxLength": 128,
                    "minLength": 1,
                    "type": "string"
                  },
                  "title": {
                    "maxLength": 120,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "List",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "from",
                  "itemTitle"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "label": {
                    "maxLength": 60,
                    "minLength": 1,
                    "type": "string"
                  },
                  "param": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "NumberInput",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "param",
                  "label"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "label": {
                    "maxLength": 60,
                    "minLength": 1,
                    "type": "string"
                  },
                  "param": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "SelectInput",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "param",
                  "label"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "label": {
                    "maxLength": 60,
                    "minLength": 1,
                    "type": "string"
                  },
                  "list": {
                    "default": false,
                    "type": "boolean"
                  },
                  "param": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "placeholder": {
                    "maxLength": 80,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "TextInput",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "param",
                  "label"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "fromParam": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "label": {
                    "maxLength": 60,
                    "minLength": 1,
                    "type": "string"
                  },
                  "toParam": {
                    "pattern": "^[a-z][a-z0-9_]{0,39}$",
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "DateRangeInput",
                    "type": "string"
                  }
                },
                "required": [
                  "type",
                  "fromParam",
                  "toParam",
                  "label"
                ],
                "type": "object"
              },
              {
                "additionalProperties": false,
                "properties": {
                  "label": {
                    "default": "Run",
                    "maxLength": 40,
                    "minLength": 1,
                    "type": "string"
                  },
                  "tone": {
                    "enum": [
                      "default",
                      "positive",
                      "negative",
                      "warning",
                      "muted"
                    ],
                    "type": "string"
                  },
                  "type": {
                    "const": "RunButton",
                    "type": "string"
                  }
                },
                "required": [
                  "type"
                ],
                "type": "object"
              }
            ]
          },
          "propertyNames": {
            "pattern": "^[a-z][a-z0-9_]{0,39}$",
            "type": "string"
          },
          "type": "object"
        },
        "root": {
          "pattern": "^[a-z][a-z0-9_]{0,39}$",
          "type": "string"
        }
      },
      "required": [
        "root",
        "elements"
      ],
      "type": "object"
    }
  },
  "required": [
    "meta",
    "params",
    "data",
    "compute",
    "triggers",
    "ui"
  ],
  "type": "object"
}
```

## examples/ex-01-daily-movers.json

```json
{
  "$schema": "/api/spec/schema",
  "meta": {
    "name": "Daily Movers",
    "description": "Every trading day, show the companies on your list whose price moved the most.",
    "spec_version": "1.0",
    "icon": "chart-line",
    "provenance": { "created_by": "platform" }
  },
  "params": [
    { "key": "watchlist", "label": "Companies to watch", "type": "text", "list": true, "default": ["600000.SH", "000001.SZ"] },
    { "key": "move_threshold", "label": "Count a move as unusual above", "type": "number", "default": 3, "min": 0, "max": 50, "step": 0.5, "unit": "%" },
    { "key": "top_n", "label": "How many to show", "type": "number", "default": 10, "min": 1, "max": 50, "step": 1 }
  ],
  "data": [
    {
      "key": "prices",
      "purpose": "daily closing prices for the companies on the list",
      "grain": "daily",
      "datasetHint": "tushare:daily",
      "fields": [
        { "name": "code", "type": "text", "required": true, "semantic": "security_code" },
        { "name": "d", "type": "date", "required": true, "semantic": "trade_date" },
        { "name": "px", "type": "number", "required": true },
        { "name": "prev_px", "type": "number", "required": false }
      ],
      "window": { "field": "d", "lookbackDays": 30 },
      "filters": [{ "field": "code", "op": "in", "param": "watchlist" }]
    }
  ],
  "compute": [
    {
      "id": "with_change",
      "kind": "operation",
      "op": "derive",
      "input": "prices",
      "title": "Work out each day's move",
      "params": { "columns": { "pct_move": "(px - prev_px) / prev_px * 100" } }
    },
    {
      "id": "unusual",
      "kind": "operation",
      "op": "filter",
      "input": "with_change",
      "title": "Keep only the unusual moves",
      "key": true,
      "params": { "where": "abs(pct_move) >= $params.move_threshold" }
    },
    {
      "id": "movers",
      "kind": "operation",
      "op": "sort_limit",
      "input": "unusual",
      "title": "Biggest movers first",
      "key": true,
      "params": { "by": [{ "col": "pct_move", "dir": "desc" }], "limit": { "param": "top_n" } }
    },
    {
      "id": "mover_count",
      "kind": "operation",
      "op": "aggregate",
      "input": "unusual",
      "params": { "by": [], "metrics": [{ "fn": "count", "as": "n" }] }
    }
  ],
  "triggers": [
    { "kind": "manual" },
    { "kind": "market", "at": "close", "offsetMinutes": 30 }
  ],
  "ui": {
    "root": "page",
    "elements": {
      "page": { "type": "Section", "columns": 1, "children": ["controls", "headline", "table"] },
      "controls": { "type": "Section", "title": "Settings", "columns": 3, "children": ["w", "t", "n", "run"] },
      "w": { "type": "TextInput", "param": "watchlist", "label": "Companies", "list": true },
      "t": { "type": "NumberInput", "param": "move_threshold", "label": "Unusual above (%)" },
      "n": { "type": "NumberInput", "param": "top_n", "label": "How many to show" },
      "run": { "type": "RunButton", "label": "Run" },
      "headline": { "type": "Metric", "label": "Companies with an unusual move", "from": "mover_count", "value": "n", "format": "integer" },
      "table": {
        "type": "Table",
        "title": "Biggest movers",
        "from": "movers",
        "columns": [
          { "col": "code", "label": "Company", "format": "text" },
          { "col": "d", "label": "Date", "format": "date" },
          { "col": "px", "label": "Close", "format": "money" },
          { "col": "pct_move", "label": "Move", "format": "percent" }
        ],
        "emptyHint": "No company on your list moved more than the threshold."
      }
    }
  }
}
```

## references/blocks.md

# blocks

## Contents

- meta
- params
- data
- triggers
- Step kind: sql
- Step kind: expression
- Step kind: ai
- Step kind: code
- manual
- schedule
- market
- alert

## meta

Name and describe the application and declare its specification version.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| description | string | yes | description; minLength: 1; maxLength: 400 |
| icon | string | no | icon; minLength: 1; maxLength: 40 |
| name | string | yes | name; minLength: 1; maxLength: 80 |
| provenance | object | no | provenance |
| provenance.created_by | "platform" / "external" | yes | created by |
| provenance.imported_at | string | no | imported at; minLength: 1; maxLength: 40 |
| provenance.model | string | no | model; minLength: 1; maxLength: 120 |
| provenance.tool | string | no | tool; minLength: 1; maxLength: 120 |
| spec_version | string | yes | spec version; minLength: 1; maxLength: 16 |
| theme | "daylight" / "night" / "paper" / "desk" | no | theme |
| updated_at | string | no | updated at; minLength: 1; maxLength: 40 |

Example:

```json
{
  "description": "Review invented daily price changes.",
  "name": "Harbor Prices",
  "spec_version": "1.0"
}
```

## params

Declare settings that controls and calculations can read when the application runs.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| default | string or number or boolean or array of string | no | default |
| key | string | yes | key; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| label | string | yes | label; minLength: 1; maxLength: 80 |
| list | boolean | no | list |
| max | number | no | max |
| min | number | no | min |
| options | array of object | no | options; minItems: 1; maxItems: 100 |
| options[].label | string | yes | label; minLength: 1; maxLength: 200 |
| options[].value | string | yes | value; minLength: 1; maxLength: 200 |
| step | number | no | step |
| type | "text" / "number" / "date" / "boolean" | yes | type |
| unit | string | no | unit; minLength: 1; maxLength: 16 |

Example:

```json
[
  {
    "default": 10,
    "key": "harbor_limit",
    "label": "Rows to show",
    "max": 50,
    "min": 1,
    "type": "number"
  }
]
```

## data

Declare required fields and optional windows or parameter filters without embedding data rows.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| datasetHint | string | no | dataset Hint; minLength: 1; maxLength: 100 |
| fields | array of object | yes | fields; minItems: 1; maxItems: 100 |
| fields[].name | string | yes | name; minLength: 1; maxLength: 128 |
| fields[].required | boolean | yes | required |
| fields[].semantic | string | no | semantic; minLength: 1; maxLength: 40 |
| fields[].type | "text" / "number" / "date" / "boolean" | yes | type |
| filters | array of object | no | filters; maxItems: 20 |
| filters[].field | string | yes | field; minLength: 1; maxLength: 128 |
| filters[].op | "eq" / "neq" / "gt" / "gte" / "lt" / "lte" / "in" / "not_in" / "contains" | yes | op |
| filters[].param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| grain | "daily" / "weekly" / "monthly" / "quarterly" / "yearly" / "snapshot" | no | grain |
| key | string | yes | key; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| purpose | string | no | purpose; minLength: 1; maxLength: 200 |
| window | object | no | window |
| window.field | string | yes | field; minLength: 1; maxLength: 128 |
| window.lookbackDays | integer | yes | lookback Days; maximum: 3650 |

Example:

```json
[
  {
    "fields": [
      {
        "name": "harbor_price",
        "required": true,
        "type": "number"
      }
    ],
    "grain": "daily",
    "key": "harbor_prices"
  }
]
```

## triggers

Declare when the application runs, by hand, by schedule or around trading hours.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| choice 1.kind | "manual" | yes | kind |
| choice 2.cron | string | yes | cron; pattern: "^\\s*\\S+(\\s+\\S+){4}\\s*$" |
| choice 2.kind | "schedule" | yes | kind |
| choice 2.tz | string | no | tz; minLength: 1; maxLength: 64; default: "Asia/Shanghai" |
| choice 3.at | "open" / "close" | yes | at |
| choice 3.calendar | "SSE" | no | calendar; default: "SSE" |
| choice 3.kind | "market" | yes | kind |
| choice 3.offsetMinutes | integer | no | offset Minutes; minimum: -240; maximum: 240; default: 0 |
| choice 4.condition | string | yes | condition; minLength: 1; maxLength: 2000 |
| choice 4.cron | string | yes | cron; pattern: "^\\s*\\S+(\\s+\\S+){4}\\s*$" |
| choice 4.kind | "alert" | yes | kind |
| choice 4.tz | string | no | tz; minLength: 1; maxLength: 64; default: "Asia/Shanghai" |

Example:

```json
[
  {
    "kind": "manual"
  }
]
```

## Step kind: sql

Run a single allowed SELECT or WITH query over declared input relations.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| id | string | yes | id; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| input | array of string | no | input; maxItems: 8 |
| key | boolean | no | key |
| kind | "sql" | yes | kind |
| sql | string | yes | sql; minLength: 1; maxLength: 20000 |
| title | string | no | title; minLength: 1; maxLength: 120 |

Example:

```json
{
  "id": "harbor_total",
  "input": [
    "harbor_prices"
  ],
  "kind": "sql",
  "sql": "SELECT sum(harbor_price) AS harbor_total FROM harbor_prices"
}
```

## Step kind: expression

Evaluate a one-line formula to produce a single value for later calculations.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| expr | string | yes | expr; minLength: 1; maxLength: 2000 |
| id | string | yes | id; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| input | string | no | input; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| key | boolean | no | key |
| kind | "expression" | yes | kind |
| title | string | no | title; minLength: 1; maxLength: 120 |

Example:

```json
{
  "expr": "2 * 3",
  "id": "harbor_assumption",
  "kind": "expression"
}
```

## Step kind: ai

Ask the configured model about input rows and declare the shape of its response.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| id | string | yes | id; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| input | string | yes | input; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| key | boolean | no | key |
| kind | "ai" | yes | kind |
| params | object | yes | params |
| params.instructions | string | yes | instructions; minLength: 1; maxLength: 4000 |
| params.max_input_chars | integer | no | max input chars; minimum: 100; maximum: 60000; default: 20000 |
| params.max_rows | integer or object | no | max rows; default: 50 |
| params.max_rows.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| params.mode | "whole" / "per_row" | yes | mode |
| params.on_error | "null" / "fail" | no | on error; default: "null" |
| params.output | object or object or object | yes | output |
| params.output.choice 1.kind | "text" | yes | kind |
| params.output.choice 2.kind | "enum" | yes | kind |
| params.output.choice 2.values | array of string | yes | values; minItems: 2; maxItems: 32 |
| params.output.choice 3.fields | object | yes | fields |
| params.output.choice 3.kind | "object" | yes | kind |
| title | string | no | title; minLength: 1; maxLength: 120 |

Example:

```json
{
  "id": "harbor_summary",
  "input": "harbor_prices",
  "kind": "ai",
  "params": {
    "instructions": "Summarize harbor_price.",
    "max_input_chars": 2000,
    "max_rows": 10,
    "mode": "whole",
    "on_error": "null",
    "output": {
      "kind": "text"
    }
  }
}
```

## Step kind: code

Run sandboxed JavaScript with declared inputs and output columns, optionally carrying state across successful runs.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| body | string | yes | body; minLength: 1; maxLength: 40000 |
| carry_state | boolean | no | carry state; default: false |
| id | string | yes | id; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| input | array of string | yes | input; minItems: 1; maxItems: 3 |
| key | boolean | no | key |
| kind | "code" | yes | kind |
| output | object | yes | output |
| output.columns | array of object | yes | columns; minItems: 1; maxItems: 64 |
| output.columns[].name | string | yes | name; minLength: 1; maxLength: 128 |
| output.columns[].type | "text" / "number" / "date" / "boolean" | yes | type |
| title | string | no | title; minLength: 1; maxLength: 120 |

Example:

```json
{
  "body": "return [{ harbor_value: 1 }];",
  "carry_state": false,
  "id": "harbor_constant",
  "input": [
    "harbor_prices"
  ],
  "kind": "code",
  "output": {
    "columns": [
      {
        "name": "harbor_value",
        "type": "number"
      }
    ]
  }
}
```

## manual

Allow a person to run the application with its current settings.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| kind | "manual" | yes | kind |

Example:

```json
{
  "kind": "manual"
}
```

## schedule

Run on a five-field cron schedule in the named time zone.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| cron | string | yes | cron; pattern: "^\\s*\\S+(\\s+\\S+){4}\\s*$" |
| kind | "schedule" | yes | kind |
| tz | string | no | tz; minLength: 1; maxLength: 64; default: "Asia/Shanghai" |

Example:

```json
{
  "cron": "0 8 * * 1-5",
  "kind": "schedule",
  "tz": "Asia/Shanghai"
}
```

## market

Run before or after market opening or closing on actual trading days in the SSE calendar.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| at | "open" / "close" | yes | at |
| calendar | "SSE" | no | calendar; default: "SSE" |
| kind | "market" | yes | kind |
| offsetMinutes | integer | no | offset Minutes; minimum: -240; maximum: 240; default: 0 |

Example:

```json
{
  "at": "close",
  "calendar": "SSE",
  "kind": "market",
  "offsetMinutes": 15
}
```

## alert

Run on a schedule and raise a notification only when the result condition holds.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| condition | string | yes | condition; minLength: 1; maxLength: 2000 |
| cron | string | yes | cron; pattern: "^\\s*\\S+(\\s+\\S+){4}\\s*$" |
| kind | "alert" | yes | kind |
| tz | string | no | tz; minLength: 1; maxLength: 64; default: "Asia/Shanghai" |

Example:

```json
{
  "condition": "harbor_assumption > 5",
  "cron": "0 16 * * 1-5",
  "kind": "alert",
  "tz": "Asia/Shanghai"
}
```

## references/data.md

# data

## Contents

- tushare:adj_factor
- tushare:balancesheet
- tushare:cashflow
- tushare:cb_basic
- tushare:cb_daily
- tushare:cb_price_chg
- tushare:cb_redeem
- tushare:cn_cpi
- tushare:cn_lpr
- tushare:daily
- tushare:daily_basic
- tushare:disclosure
- tushare:dividend
- tushare:etf_basic
- tushare:etf_fund_daily
- tushare:etf_index
- tushare:etf_share
- tushare:factor_list
- tushare:fina_indicator
- tushare:fund_basic
- tushare:fund_nav
- tushare:fund_portfolio
- tushare:income
- tushare:index_daily
- tushare:index_member
- tushare:limit_list_d
- tushare:limit_list_d_down
- tushare:margin
- tushare:moneyflow_hsgt
- tushare:new_share
- tushare:pledge_stat
- tushare:sge_daily
- tushare:stk_managers
- tushare:stock_basic
- tushare:top10_holders
- tushare:trade_cal
- tushare:yc_cb

Choose a CSV or XLSX spreadsheet in the data connection screen and upload it. Review the detected column names and types, then connect the matching columns to the application.
## tushare:adj_factor

Name: Adjustment Factor.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| adj_factor | number |
| trade_date | date |
| ts_code | text |
## tushare:balancesheet

Name: Balance Sheet.

Coverage: 2020-01-01 to 2026-06-30.

| Name | Type |
| --- | --- |
| accounts_receiv | number |
| ann_date | date |
| end_date | date |
| fix_assets | number |
| goodwill | number |
| intan_assets | number |
| inventories | number |
| money_cap | number |
| report_type | number |
| total_assets | number |
| total_cur_assets | number |
| total_cur_liab | number |
| total_hldr_eqy_exc_min_int | number |
| total_liab | number |
| total_nca | number |
| total_ncl | number |
| ts_code | text |
## tushare:cashflow

Name: Cash Flow Statement.

Coverage: 2020-01-01 to 2026-06-30.

| Name | Type |
| --- | --- |
| c_cash_equ_end_period | number |
| end_date | date |
| free_cashflow | number |
| n_cash_flows_fnc_act | number |
| n_cashflow_act | number |
| n_cashflow_inv_act | number |
| report_type | number |
| ts_code | text |
## tushare:cb_basic

Name: Convertible Bond Basic Info.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| bond_full_name | text |
| bond_short_name | text |
| conv_end_date | date |
| conv_price | number |
| conv_start_date | date |
| coupon_rate | number |
| issue_rating | text |
| issue_size | number |
| list_date | date |
| maturity | number |
| maturity_date | date |
| newest_rating | text |
| par | number |
| rate_type | text |
| stk_code | text |
| stk_short_name | text |
| ts_code | text |
## tushare:cb_daily

Name: Convertible Bond Daily Data.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| amount | number |
| bond_over_rate | number |
| bond_value | number |
| cb_over_rate | number |
| cb_value | number |
| change | number |
| close | number |
| high | number |
| low | number |
| open | number |
| pct_chg | number |
| pre_close | number |
| trade_date | date |
| ts_code | text |
| vol | number |
## tushare:cb_price_chg

Name: CB Conversion Price Changes.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| bond_short_name | text |
| change_date | date |
| conversion_price_after | number |
| conversion_price_before | number |
| initial_conversion_price | number |
| publication_date | date |
| ticker | text |
## tushare:cb_redeem

Name: Convertible Bond Redemption.

Coverage: 2015-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| ann_date | date |
| call_amount | number |
| call_date | date |
| call_price | number |
| call_price_tax | number |
| call_reg_date | date |
| call_type | text |
| call_vol | number |
| is_call | text |
| payment_date | date |
| ts_code | text |
## tushare:cn_cpi

Name: China CPI.

Coverage: 2015-01-01 to 2026-09-30.

| Name | Type |
| --- | --- |
| cnt_mom | number |
| cnt_val | number |
| cnt_yoy | number |
| month | date |
| nt_accu | number |
| nt_mom | number |
| nt_val | number |
| nt_yoy | number |
| town_mom | number |
| town_val | number |
| town_yoy | number |
## tushare:cn_lpr

Name: China Loan Prime Rate.

Coverage: 2015-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| 1y | number |
| 5y | number |
| date | date |
## tushare:daily

Name: Daily Stock Prices.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| amount | number |
| change | number |
| close | number |
| high | number |
| low | number |
| open | number |
| pct_chg | number |
| pre_close | number |
| trade_date | date |
| ts_code | text |
| vol | number |
## tushare:daily_basic

Name: Daily Basic Indicators.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| circ_mv | number |
| close | number |
| dv_ratio | number |
| dv_ttm | number |
| float_share | number |
| free_share | number |
| pb | number |
| pe | number |
| pe_ttm | number |
| ps | number |
| ps_ttm | number |
| total_mv | number |
| total_share | number |
| trade_date | date |
| ts_code | text |
| turnover_rate | number |
| turnover_rate_f | number |
| volume_ratio | number |
## tushare:disclosure

Name: Announcements.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| announcement_date | date |
| announcement_title | text |
| security_name | text |
| ticker | text |
| url | text |
## tushare:dividend

Name: Dividend Data.

Coverage: 2015-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| ann_date | date |
| cash_div | number |
| cash_div_tax | number |
| div_proc | text |
| end_date | date |
| ex_date | date |
| pay_date | date |
| record_date | date |
| stk_div | number |
| ts_code | text |
## tushare:etf_basic

Name: ETF Basic Information.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| cname | text |
| etf_type | text |
| exchange | text |
| index_code | text |
| index_name | text |
| list_date | date |
| list_status | text |
| mgr_name | text |
| mgt_fee | number |
| name | text |
| setup_date | date |
| ts_code | text |
## tushare:etf_fund_daily

Name: ETF Fund Daily Indicators.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| close | number |
| discount | number |
| trade_date | date |
| ts_code | text |
| unit_nav | number |
| vol | number |
## tushare:etf_index

Name: ETF Tracking Index Info.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| index_code | text |
| index_name | text |
| index_type | text |
| ts_code | text |
## tushare:etf_share

Name: ETF Share Size.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| float_share | number |
| total_share | number |
| trade_date | date |
| ts_code | text |
## tushare:factor_list

Name: Available Factor List.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| asset_class | text |
| factor_category | text |
| factor_description | text |
| factor_name | text |
## tushare:fina_indicator

Name: Financial Indicators.

Coverage: 2020-01-01 to 2026-06-30.

| Name | Type |
| --- | --- |
| assets_turn | number |
| bps | number |
| current_ratio | number |
| debt_to_assets | number |
| end_date | date |
| eps | number |
| gross_margin | number |
| netprofit_margin | number |
| ocfps | number |
| quick_ratio | number |
| roa | number |
| roe | number |
| ts_code | text |
## tushare:fund_basic

Name: Fund Basic Information.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| benchmark | text |
| c_fee | number |
| custodian | text |
| found_date | date |
| fund_type | text |
| invest_type | text |
| issue_amount | number |
| list_date | date |
| m_fee | number |
| management | text |
| name | text |
| status | text |
| ts_code | text |
| type | text |
## tushare:fund_nav

Name: Fund NAV.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| accum_nav | number |
| adj_nav | number |
| ann_date | date |
| nav_date | date |
| total_netasset | number |
| ts_code | text |
| unit_nav | number |
| update_flag | number |
## tushare:fund_portfolio

Name: Fund Portfolio Holdings.

Coverage: 2024-01-01 to 2026-06-30.

| Name | Type |
| --- | --- |
| amount | number |
| ann_date | date |
| end_date | date |
| mkv | number |
| stk_float_ratio | number |
| stk_mkv_ratio | number |
| symbol | text |
| ts_code | text |
## tushare:income

Name: Income Statement.

Coverage: 2020-01-01 to 2026-06-30.

| Name | Type |
| --- | --- |
| admin_exp | number |
| ann_date | date |
| basic_eps | number |
| diluted_eps | number |
| ebit | number |
| ebitda | number |
| end_date | date |
| fin_exp | number |
| invest_income | number |
| n_income | number |
| n_income_attr_p | number |
| operate_profit | number |
| report_type | number |
| revenue | number |
| sell_exp | number |
| total_cogs | number |
| total_profit | number |
| total_revenue | number |
| ts_code | text |
## tushare:index_daily

Name: Index Daily Data.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| amount | number |
| change | number |
| close | number |
| high | number |
| low | number |
| open | number |
| pct_chg | number |
| pre_close | number |
| trade_date | date |
| ts_code | text |
| vol | number |
## tushare:index_member

Name: Index Constituent Members.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| in_date | date |
| is_new | text |
| l1_code | text |
| l1_name | text |
| name | text |
| out_date | date |
| ts_code | text |
## tushare:limit_list_d

Name: Limit-Up Events.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| amount | number |
| code | text |
| high | number |
| is_limit_up | number |
| last_close | number |
| limit_down | number |
| limit_time | text |
| limit_up | number |
| low | number |
| name | text |
| open | number |
| price | number |
| trade_date | date |
## tushare:limit_list_d_down

Name: Limit-Down Events.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| amount | number |
| change | number |
| change_rate | number |
| code | text |
| limit_price | number |
| name | text |
| pre_close_price | number |
| price | number |
| trade_date | date |
| volume | number |
## tushare:margin

Name: Margin Trading Data.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| FINBALANCE | number |
| FINBUYAMT | number |
| FINREPAYAMT | number |
| MRGGBAL | number |
| MRGNREPAYAMT | number |
| MRGNSELLAMT | number |
| SECODE | text |
| SYMBOL | text |
| TRADEDATE | date |
## tushare:moneyflow_hsgt

Name: Institutional Trading Summary.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| AMOUNT | number |
| BIZSUNITNAME | text |
| BUYAMT | number |
| CHGTYPE | text |
| SALEAMT | number |
| SYMBOL | text |
| TRADEDATE | date |
| TRANSDIR | text |
## tushare:new_share

Name: IPO Data.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| ISSPUBDATE | date |
| LISTDATE | date |
| PS_ISS_PRC | number |
| SESNAME | text |
## tushare:pledge_stat

Name: Share Pledge Statistics.

Coverage: 2015-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| end_date | date |
| pledge_count | number |
| pledge_ratio | number |
| rest_pledge | number |
| total_share | number |
| ts_code | text |
| unrest_pledge | number |
## tushare:sge_daily

Name: Shanghai Gold Spot Daily.

Coverage: 2015-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| amount | number |
| change | number |
| close | number |
| high | number |
| low | number |
| open | number |
| pct_change | number |
| price_avg | number |
| trade_date | date |
| ts_code | text |
| vol | number |
## tushare:stk_managers

Name: Company Executives.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| ann_date | date |
| begin_date | date |
| birthday | text |
| edu | text |
| end_date | date |
| gender | text |
| lev | text |
| name | text |
| national | text |
| title | text |
| ts_code | text |
## tushare:stock_basic

Name: Stock Basic Information.

Coverage: not specified to not specified.

| Name | Type |
| --- | --- |
| area | text |
| industry | text |
| list_date | date |
| name | text |
| symbol | text |
| ts_code | text |
## tushare:top10_holders

Name: Top 10 Shareholders.

Coverage: 2024-01-01 to 2026-06-30.

| Name | Type |
| --- | --- |
| ann_date | date |
| end_date | date |
| hold_amount | number |
| hold_change | number |
| hold_float_ratio | number |
| hold_ratio | number |
| holder_name | text |
| holder_type | text |
| ts_code | text |
## tushare:trade_cal

Name: Trading Calendar.

Coverage: 2026-01-01 to 2026-12-31.

| Name | Type |
| --- | --- |
| cal_date | date |
| exchange | text |
| is_open | number |
| pretrade_date | date |
## tushare:yc_cb

Name: Convertible Bond Yield Curve.

Coverage: 2024-01-01 to 2026-10-10.

| Name | Type |
| --- | --- |
| close | number |
| conv_value | number |
| duration | number |
| premium_rate | number |
| trade_date | date |
| ts_code | text |
| ytm | number |

## references/errors.md

# errors

## Contents

- E_BAD_CRON
- E_BAD_EXPRESSION
- E_BAD_SQL
- E_CYCLE
- E_ELEMENT_CYCLE
- E_LIMIT_AI_STEPS
- E_LIMIT_CODE_STEPS
- E_LIMIT_ELEMENTS
- E_LIMIT_NESTING
- E_LIMIT_STEPS
- E_NO_TRIGGER
- E_PARSE_EMPTY
- E_PARSE_JSON
- E_PARSE_NOT_OBJECT
- E_REF_DUPLICATE_NAME
- E_REF_UNKNOWN_ELEMENT
- E_REF_UNKNOWN_PARAM
- E_REF_UNKNOWN_RELATION
- E_REF_UNKNOWN_ROOT
- E_SCHEMA_CUSTOM
- E_SCHEMA_ENUM
- E_SCHEMA_PATTERN
- E_SCHEMA_RANGE
- E_SCHEMA_REQUIRED
- E_SCHEMA_SPEC_VERSION
- E_SCHEMA_TYPE
- E_SCHEMA_UNION
- E_SCHEMA_UNKNOWN_KEY
- E_SELF_REFERENCE
- W_CODE_COULD_BE_OPERATION
- W_DEAD_CONTROL
- W_NO_MANUAL_TRIGGER
- W_ORPHAN_ELEMENT
- W_SHORT_HISTORY
- W_SQL_COULD_BE_OPERATION
- W_SURROUNDING_TEXT
- W_UNKNOWN_ICON
- W_UNUSED_DATA
- W_UNUSED_PARAM
- W_UNUSED_STEP

## E_BAD_CRON

A schedule is not a valid five-field cron expression.

Hint: Use five schedule parts with valid ranges and increments.
## E_BAD_EXPRESSION

A formula could not be understood.

Hint: Correct the formula using supported syntax and functions.
## E_BAD_SQL

A SQL step is not a single SELECT or WITH, or uses something not allowed.

Hint: Use one allowed SELECT or WITH statement over declared inputs.
## E_CYCLE

Two or more steps depend on each other, so no order can run them.

Hint: Remove the circular dependencies between steps.
## E_ELEMENT_CYCLE

Sections contain each other in a loop.

Hint: Remove the loop in Section children.
## E_LIMIT_AI_STEPS

More than four AI steps in one application.

Hint: Reduce the application to at most four ai steps.
## E_LIMIT_CODE_STEPS

More than one custom-code step in one application.

Hint: Combine custom logic into at most one code step.
## E_LIMIT_ELEMENTS

Too many screen elements.

Hint: Reduce the screen to at most 60 elements.
## E_LIMIT_NESTING

Sections are nested too deeply.

Hint: Flatten nested Sections to the allowed depth in the report.
## E_LIMIT_STEPS

Too many calculation steps.

Hint: Reduce the application to at most 60 calculation steps.
## E_NO_TRIGGER

An application needs at least one trigger.

Hint: Add a manual trigger or another supported trigger.
## E_PARSE_EMPTY

The file is empty.

Hint: Supply the complete application instead of an empty file.
## E_PARSE_JSON

The file is not valid JSON.

Hint: Fix the syntax and supply one complete JSON object.
## E_PARSE_NOT_OBJECT

The top level of an application must be a JSON object.

Hint: Supply an application object rather than a list or scalar.
## E_REF_DUPLICATE_NAME

Two things claim the same name. Data keys and step ids share one namespace.

Hint: Give each data key and step id a distinct name.
## E_REF_UNKNOWN_ELEMENT

A section lists a child element that does not exist.

Hint: Use an existing element id in children.
## E_REF_UNKNOWN_PARAM

Something names a parameter that was never declared.

Hint: Use a declared params key, or declare the missing setting.
## E_REF_UNKNOWN_RELATION

A step reads a table that no data requirement or earlier step produces.

Hint: Point at an existing data key or step id.
## E_REF_UNKNOWN_ROOT

The screen names a root element that does not exist.

Hint: Set ui.root to an existing element id.
## E_SCHEMA_CUSTOM

A value broke a rule specific to this field.

Hint: Follow the specific rule in the report hint.
## E_SCHEMA_ENUM

A value is not one of the allowed choices.

Hint: Choose one of the allowed values in the property table.
## E_SCHEMA_PATTERN

A value does not match the required form.

Hint: Use the required spelling and identifier format.
## E_SCHEMA_RANGE

A number or a length is outside the allowed range.

Hint: Keep the value or length within the stated bounds.
## E_SCHEMA_REQUIRED

A required field is missing.

Hint: Add the missing required property.
## E_SCHEMA_SPEC_VERSION

The specification version is missing or unsupported.

Hint: Set meta.spec_version to "1.0".
## E_SCHEMA_TYPE

A value is the wrong type.

Hint: Use the type required by the named property.
## E_SCHEMA_UNION

A value does not match any allowed shape.

Hint: Use one complete allowed shape, without mixing alternatives.
## E_SCHEMA_UNKNOWN_KEY

A key is not part of the specification. Usually a typo.

Hint: Remove or correct the unrecognised key.
## E_SELF_REFERENCE

A step reads its own output.

Hint: Read a different input instead of the step’s own output.
## W_CODE_COULD_BE_OPERATION

A custom-code step does something a named operation already does.

Hint: Replace the code step with the suggested named operation.
## W_DEAD_CONTROL

A parameter has a control on screen but nothing in the calculation reads it, so the control does nothing.

Hint: Connect the controlled setting to a calculation or remove the control.
## W_NO_MANUAL_TRIGGER

The application cannot be run by hand.

Hint: Add a manual trigger so the person can run by hand.
## W_ORPHAN_ELEMENT

An element is declared but nothing on the screen shows it.

Hint: Include the element in a reachable Section or remove it.
## W_SHORT_HISTORY

The data does not go back as far as this application asks for.

Hint: Connect a source with more history or shorten the requested window.
## W_SQL_COULD_BE_OPERATION

A SQL step does something a named operation already does.

Hint: Replace the SQL step with the suggested named operation.
## W_SURROUNDING_TEXT

The application was wrapped in a code fence or surrounded by prose. It was read anyway.

Hint: Supply the application alone without fences or surrounding prose.
## W_UNKNOWN_ICON

The icon name is not one we ship. A default will be used.

Hint: Choose an icon from the supported icon names or omit it.
## W_UNUSED_DATA

A data requirement is declared but no step reads it.

Hint: Read the data requirement in a step or remove it.
## W_UNUSED_PARAM

A parameter is declared but nothing uses it.

Hint: Read the setting in calculations or remove it.
## W_UNUSED_STEP

A step produces a table that nothing reads.

Hint: Use the result in another step or on screen, or remove the step.

## references/ops-finance.md

# ops-finance

## Contents

- ai
- factor
- irr

## ai

Return model responses as a typed table for the whole input or individual rows using the declared text, enum or object output shape.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| instructions | string | yes | instructions; minLength: 1; maxLength: 4000 |
| max_input_chars | integer | no | max input chars; minimum: 100; maximum: 60000; default: 20000 |
| max_rows | integer or object | no | max rows; default: 50 |
| max_rows.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| mode | "whole" / "per_row" | yes | mode |
| on_error | "null" / "fail" | no | on error; default: "null" |
| output | object or object or object | yes | output |
| output.choice 1.kind | "text" | yes | kind |
| output.choice 2.kind | "enum" | yes | kind |
| output.choice 2.values | array of string | yes | values; minItems: 2; maxItems: 32 |
| output.choice 3.fields | object | yes | fields |
| output.choice 3.kind | "object" | yes | kind |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "ai",
  "params": {
    "instructions": "Summarize the pattern in harbor_price and harbor_volume.",
    "max_input_chars": 20000,
    "max_rows": 50,
    "mode": "whole",
    "on_error": "null",
    "output": {
      "fields": {
        "harbor_summary": "string"
      },
      "kind": "object"
    }
  }
}
```


## factor

Return one row per security on its latest eligible day with ts_code, trade_date and a column named after the chosen market factor.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| as_of | string | no | as of; pattern: "^\\d{4}-\\d{2}-\\d{2}$" |
| factor | string | yes | factor; minLength: 1; maxLength: 60 |
| universe | string | no | universe; pattern: "^[a-z][a-z0-9_]{0,39}$" |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "factor",
  "params": {
    "as_of": "2026-01-30",
    "factor": "momentum_20d",
    "universe": "harbor_universe"
  }
}
```

Supported factors (every factor also needs ts_code and trade_date):

| Factor | Meaning | Needed columns |
| --- | --- | --- |
| avg_amount_20d | average daily traded value over the last 20 trading days | amount |
| avg_volume_20d | average daily volume over the last 20 trading days | vol |
| book_to_price | book value per unit of price (1 / P/B), blank when book value is negative | pb |
| dividend_yield | dividends of the last 12 months per unit of price, as a fraction | dv_ttm |
| earnings_yield | earnings per unit of price (1 / P/E), blank when earnings are negative | pe |
| high_gap_250d | how far the price sits below its highest close of the last 250 trading days | close |
| log_size | natural logarithm of total market value | total_mv |
| ma_gap_20d | how far the price sits above its 20-day average | close |
| ma_gap_60d | how far the price sits above its 60-day average | close |
| momentum_120d | price change over the last 120 trading days | close |
| momentum_20d | price change over the last 20 trading days | close |
| momentum_250d | price change over the last 250 trading days | close |
| momentum_5d | price change over the last 5 trading days | close |
| momentum_60d | price change over the last 60 trading days | close |
| turnover_20d | average daily turnover rate over the last 20 trading days | turnover_rate |
| volatility_20d | yearly-scaled spread of daily returns over the last 20 trading days | close |
| volatility_60d | yearly-scaled spread of daily returns over the last 60 trading days | close |
| volume_ratio_5_20d | average volume of the last 5 days divided by that of the last 20 | vol |
## irr

Return one annual break-even rate as a scalar value, read from the single irr column.

Inputs: 1. Output shape: scalar.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| amount_col | string | yes | amount col; minLength: 1; maxLength: 128 |
| date_col | string | yes | date col; minLength: 1; maxLength: 128 |
| guess | number | no | guess |
| max_iter | integer | no | max iter; minimum: 1; maximum: 100; default: 100 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "irr",
  "params": {
    "amount_col": "harbor_payment",
    "date_col": "harbor_day",
    "guess": 0.1,
    "max_iter": 100
  }
}
```

## references/ops-shaping.md

# ops-shaping

## Contents

- aggregate
- derive
- filter
- join
- pivot
- sort_limit

## aggregate

Return one row per group with the grouping columns and named summary columns.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| by | array of string | yes | by; maxItems: 8 |
| metrics | array of object | yes | metrics; minItems: 1; maxItems: 32 |
| metrics[].as | string | yes | as; minLength: 1; maxLength: 128 |
| metrics[].fn | "sum" / "mean" / "median" / "min" / "max" / "count" / "count_distinct" / "stddev" / "var" / "quantile" | yes | fn |
| metrics[].of | string | no | of; minLength: 1; maxLength: 128 |
| metrics[].p | number | no | p; minimum: 0; maximum: 1 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "aggregate",
  "params": {
    "by": [
      "harbor_sector"
    ],
    "metrics": [
      {
        "as": "harbor_average",
        "fn": "mean",
        "of": "harbor_price"
      }
    ]
  }
}
```


## derive

Keep input columns and append the named calculated columns.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| columns | object | yes | columns |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "derive",
  "params": {
    "columns": {
      "harbor_gain": "harbor_price - harbor_cost"
    }
  }
}
```


## filter

Keep matching rows with all input columns unchanged.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| where | string | yes | where; minLength: 1; maxLength: 2000 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "filter",
  "params": {
    "where": "harbor_price > 20"
  }
}
```


## join

Combine matching rows, retaining left columns and non-key right columns, with right relation suffixes and numbered suffixes for name collisions.

Inputs: 2. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| asof_on | array of value | no | asof on; minItems: 2; maxItems: 2 |
| direction | "backward" / "forward" / "nearest" | no | direction |
| how | "inner" / "left" / "asof" | yes | how |
| on | array of array of value | yes | on; minItems: 1; maxItems: 8 |
| right | string | yes | right; pattern: "^[a-z][a-z0-9_]{0,39}$" |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "join",
  "params": {
    "how": "left",
    "on": [
      [
        "harbor_code",
        "harbor_code"
      ]
    ],
    "right": "harbor_sectors"
  }
}
```


## pivot

Return index columns and one summary column per category in the pivot column.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| agg | "sum" / "mean" / "median" / "min" / "max" / "count" / "count_distinct" / "stddev" / "var" / "quantile" | yes | agg |
| index | array of string | yes | index; minItems: 1; maxItems: 4 |
| on | string | yes | on; minLength: 1; maxLength: 128 |
| values | string | yes | values; minLength: 1; maxLength: 128 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "pivot",
  "params": {
    "agg": "mean",
    "index": [
      "harbor_day"
    ],
    "on": "harbor_sector",
    "values": "harbor_price"
  }
}
```


## sort_limit

Sort rows and optionally skip or limit them while retaining all input columns.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| by | array of object | yes | by; minItems: 1; maxItems: 8 |
| by[].col | string | yes | col; minLength: 1; maxLength: 128 |
| by[].dir | "asc" / "desc" | yes | dir |
| limit | integer or object | no | limit |
| limit.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| offset | integer or object | no | offset |
| offset.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "sort_limit",
  "params": {
    "by": [
      {
        "col": "harbor_price",
        "dir": "desc"
      }
    ],
    "limit": 10,
    "offset": 0
  }
}
```

## references/ops-statistics.md

# ops-statistics

## Contents

- correlate
- describe
- rank
- regress
- zscore

## correlate

Return a long table with one row per distinct column pair and columns col_a, col_b, corr and n.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| columns | array of string | yes | columns; minItems: 2; maxItems: 32 |
| method | "pearson" / "spearman" | yes | method |
| min_periods | integer | no | min periods; minimum: 2; maximum: 100000 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "correlate",
  "params": {
    "columns": [
      "harbor_price",
      "harbor_volume"
    ],
    "method": "pearson",
    "min_periods": 5
  }
}
```


## describe

Return a long table with one row per numeric column and columns column, count, mean, std, min, q25, median, q75 and max.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| columns | array of string | no | columns; maxItems: 64 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "describe",
  "params": {
    "columns": [
      "harbor_price",
      "harbor_volume"
    ]
  }
}
```


## rank

Keep input columns and append a named rank, dense rank, row number or percentile within each group.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| as | string | yes | as; minLength: 1; maxLength: 128 |
| by | string | yes | by; minLength: 1; maxLength: 128 |
| direction | "asc" / "desc" | yes | direction |
| method | "rank" / "dense" / "row_number" / "percentile" | yes | method |
| within | array of string | no | within; maxItems: 4 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "rank",
  "params": {
    "as": "harbor_rank",
    "by": "harbor_price",
    "direction": "desc",
    "method": "dense",
    "within": [
      "harbor_sector"
    ]
  }
}
```


## regress

Return a long table of fitted intercept and predictor terms with grouping columns plus term, coefficient, r2 and n.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| by | array of string | no | by; maxItems: 4 |
| x | array of string | yes | x; minItems: 1; maxItems: 16 |
| y | string | yes | y; minLength: 1; maxLength: 128 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "regress",
  "params": {
    "by": [
      "harbor_sector"
    ],
    "x": [
      "harbor_market",
      "harbor_size"
    ],
    "y": "harbor_return"
  }
}
```


## zscore

Keep input columns and append a named distance from the mean in sample standard deviations, optionally over a full rolling window.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| as | string | yes | as; minLength: 1; maxLength: 128 |
| of | string | yes | of; minLength: 1; maxLength: 128 |
| order_by | array of object | no | order by; minItems: 1; maxItems: 8 |
| order_by[].col | string | yes | col; minLength: 1; maxLength: 128 |
| order_by[].dir | "asc" / "desc" | yes | dir |
| window | integer or object | no | window |
| window.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| within | array of string | no | within; maxItems: 4 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "zscore",
  "params": {
    "as": "harbor_score",
    "of": "harbor_price",
    "order_by": [
      {
        "col": "harbor_day",
        "dir": "asc"
      }
    ],
    "window": 20,
    "within": [
      "harbor_code"
    ]
  }
}
```

## references/ops-time-series.md

# ops-time-series

## Contents

- adjust_price
- lag_change
- resample
- window

## adjust_price

Keep input columns and replace selected prices under their original names using cumulative split and dividend adjustment factors.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| base_date | string | no | base date; pattern: "^\\d{4}-\\d{2}-\\d{2}$" |
| date | array of value | yes | date; minItems: 2; maxItems: 2 |
| factor_col | string | yes | factor col; minLength: 1; maxLength: 128 |
| factor_table | string | yes | factor table; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| key | array of value | yes | key; minItems: 2; maxItems: 2 |
| mode | "forward" / "backward" | yes | mode |
| price_cols | array of string | yes | price cols; minItems: 1; maxItems: 8 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "adjust_price",
  "params": {
    "base_date": "2026-01-30",
    "date": [
      "harbor_day",
      "harbor_date"
    ],
    "factor_col": "harbor_multiplier",
    "factor_table": "harbor_adjustments",
    "key": [
      "harbor_code",
      "harbor_security"
    ],
    "mode": "forward",
    "price_cols": [
      "harbor_price"
    ]
  }
}
```


## lag_change

Keep input columns and append a named difference, fractional change or logarithmic change from an earlier row.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| as | string | yes | as; minLength: 1; maxLength: 128 |
| mode | "diff" / "pct" / "log" | yes | mode |
| of | string | yes | of; minLength: 1; maxLength: 128 |
| order_by | array of object | yes | order by; minItems: 1; maxItems: 8 |
| order_by[].col | string | yes | col; minLength: 1; maxLength: 128 |
| order_by[].dir | "asc" / "desc" | yes | dir |
| partition_by | array of string | no | partition by; maxItems: 4 |
| periods | integer or object | yes | periods |
| periods.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "lag_change",
  "params": {
    "as": "harbor_change",
    "mode": "pct",
    "of": "harbor_price",
    "order_by": [
      {
        "col": "harbor_day",
        "dir": "asc"
      }
    ],
    "partition_by": [
      "harbor_code"
    ],
    "periods": 1
  }
}
```


## resample

Return grouping columns, the original date column set to each period start, and named summary columns.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| by | array of string | no | by; maxItems: 4 |
| date_col | string | yes | date col; minLength: 1; maxLength: 128 |
| metrics | array of object | yes | metrics; minItems: 1; maxItems: 32 |
| metrics[].as | string | yes | as; minLength: 1; maxLength: 128 |
| metrics[].fn | "sum" / "mean" / "median" / "min" / "max" / "count" / "count_distinct" / "stddev" / "var" / "quantile" | yes | fn |
| metrics[].of | string | no | of; minLength: 1; maxLength: 128 |
| metrics[].p | number | no | p; minimum: 0; maximum: 1 |
| to | "week" / "month" / "quarter" / "year" | yes | to |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "resample",
  "params": {
    "by": [
      "harbor_code"
    ],
    "date_col": "harbor_day",
    "metrics": [
      {
        "as": "harbor_average",
        "fn": "mean",
        "of": "harbor_price"
      }
    ],
    "to": "month"
  }
}
```


## window

Keep input columns and append a named running or rolling summary over the ordered frame.

Inputs: 1. Output shape: table.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| as | string | yes | as; minLength: 1; maxLength: 128 |
| fn | "sum" / "mean" / "min" / "max" / "count" / "stddev" / "first" / "last" | yes | fn |
| frame | object | yes | frame |
| frame.following | integer or object | yes | following |
| frame.following.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| frame.kind | "rows" / "range" | yes | kind |
| frame.preceding | integer or object | yes | preceding |
| frame.preceding.choice 2.param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| of | string | yes | of; minLength: 1; maxLength: 128 |
| order_by | array of object | yes | order by; minItems: 1; maxItems: 8 |
| order_by[].col | string | yes | col; minLength: 1; maxLength: 128 |
| order_by[].dir | "asc" / "desc" | yes | dir |
| partition_by | array of string | no | partition by; maxItems: 4 |

Example step:

```json
{
  "id": "result",
  "input": "source",
  "kind": "operation",
  "op": "window",
  "params": {
    "as": "harbor_rolling",
    "fn": "mean",
    "frame": {
      "following": 0,
      "kind": "rows",
      "preceding": 4
    },
    "of": "harbor_price",
    "order_by": [
      {
        "col": "harbor_day",
        "dir": "asc"
      }
    ],
    "partition_by": [
      "harbor_code"
    ]
  }
}
```

## references/screen-charts.md

# screen-charts

## Contents

- Chart

## Chart

Plot daily results as a line, bar, candlestick or heatmap chart.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| chart | "line" / "bar" / "candlestick" / "heatmap" | yes | chart |
| from | string | yes | from; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| heat | object | no | heat |
| heat.value | string | yes | value; minLength: 1; maxLength: 128 |
| heat.y | string | yes | y; minLength: 1; maxLength: 128 |
| ohlc | object | no | ohlc |
| ohlc.close | string | yes | close; minLength: 1; maxLength: 128 |
| ohlc.high | string | yes | high; minLength: 1; maxLength: 128 |
| ohlc.low | string | yes | low; minLength: 1; maxLength: 128 |
| ohlc.open | string | yes | open; minLength: 1; maxLength: 128 |
| stacked | boolean | no | stacked |
| title | string | no | title; minLength: 1; maxLength: 120 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "Chart" | yes | type |
| x | string | yes | x; minLength: 1; maxLength: 128 |
| y | array of string | no | y; maxItems: 8 |

Example:

```json
{
  "chart": "line",
  "from": "prices",
  "type": "Chart",
  "x": "trade_date",
  "y": [
    "close"
  ]
}
```

## references/screen-controls.md

# screen-controls

## Contents

- DateRangeInput
- NumberInput
- RunButton
- SelectInput
- TextInput

## DateRangeInput

Edit the two named parameters that define a date range.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| fromParam | string | yes | from Param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| label | string | yes | label; minLength: 1; maxLength: 60 |
| toParam | string | yes | to Param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "DateRangeInput" | yes | type |

Example:

```json
{
  "fromParam": "start",
  "label": "Dates",
  "toParam": "end",
  "type": "DateRangeInput"
}
```

## NumberInput

Edit a named numeric parameter.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| label | string | yes | label; minLength: 1; maxLength: 60 |
| param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "NumberInput" | yes | type |

Example:

```json
{
  "label": "Rows",
  "param": "limit",
  "type": "NumberInput"
}
```

## RunButton

Run the application with its current settings.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| label | string | no | label; minLength: 1; maxLength: 40; default: "Run" |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "RunButton" | yes | type |

Example:

```json
{
  "label": "Run",
  "type": "RunButton"
}
```

## SelectInput

Choose among the declared options of a named text parameter.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| label | string | yes | label; minLength: 1; maxLength: 60 |
| param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "SelectInput" | yes | type |

Example:

```json
{
  "label": "Market",
  "param": "market",
  "type": "SelectInput"
}
```

## TextInput

Edit a named text parameter or list of text values.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| label | string | yes | label; minLength: 1; maxLength: 60 |
| list | boolean | no | list; default: false |
| param | string | yes | param; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| placeholder | string | no | placeholder; minLength: 1; maxLength: 80 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "TextInput" | yes | type |

Example:

```json
{
  "label": "Companies",
  "param": "watchlist",
  "type": "TextInput"
}
```

## references/screen-display.md

# screen-display

## Contents

- Callout
- List
- Metric
- Table
- Text

## Callout

Show a note with an optional title and semantic tone.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| text | string | yes | text; minLength: 1; maxLength: 2000 |
| title | string | no | title; minLength: 1; maxLength: 120 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "Callout" | yes | type |

Example:

```json
{
  "text": "Prices are delayed.",
  "type": "Callout"
}
```

## List

Show result rows as items with titles and optional bodies, links, tones and groups.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| emptyHint | string | no | empty Hint; minLength: 1; maxLength: 200 |
| from | string | yes | from; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| groupBy | string | no | group By; minLength: 1; maxLength: 128 |
| itemBody | string | no | item Body; minLength: 1; maxLength: 128 |
| itemLink | string | no | item Link; minLength: 1; maxLength: 128 |
| itemTitle | string | yes | item Title; minLength: 1; maxLength: 128 |
| itemTone | string | no | item Tone; minLength: 1; maxLength: 128 |
| title | string | no | title; minLength: 1; maxLength: 120 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "List" | yes | type |

Example:

```json
{
  "from": "prices",
  "itemTitle": "name",
  "type": "List"
}
```

## Metric

Show one formatted result value with an optional change and unit.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| change | string | no | change; minLength: 1; maxLength: 128 |
| format | "number" / "money" / "percent" / "integer" | no | format; default: "number" |
| from | string | yes | from; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| label | string | yes | label; minLength: 1; maxLength: 60 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "Metric" | yes | type |
| unit | string | no | unit; minLength: 1; maxLength: 16 |
| value | string | yes | value; minLength: 1; maxLength: 128 |

Example:

```json
{
  "from": "totals",
  "label": "Total",
  "type": "Metric",
  "value": "n"
}
```

## Table

Show result rows in named, formatted columns with pagination.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| columns | array of object | yes | columns; minItems: 1; maxItems: 40 |
| columns[].col | string | yes | col; minLength: 1; maxLength: 128 |
| columns[].format | "text" / "number" / "money" / "percent" / "date" / "integer" | no | format |
| columns[].label | string | no | label; minLength: 1; maxLength: 60 |
| emptyHint | string | no | empty Hint; minLength: 1; maxLength: 200 |
| from | string | yes | from; pattern: "^[a-z][a-z0-9_]{0,39}$" |
| pageSize | integer | no | page Size; minimum: 5; maximum: 200; default: 25 |
| title | string | no | title; minLength: 1; maxLength: 120 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "Table" | yes | type |

Example:

```json
{
  "columns": [
    {
      "col": "close"
    }
  ],
  "from": "prices",
  "type": "Table"
}
```

## Text

Show prose as a heading, body or caption.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| emphasis | "heading" / "body" / "caption" | no | emphasis; default: "body" |
| text | string | yes | text; minLength: 1; maxLength: 4000 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "Text" | yes | type |

Example:

```json
{
  "text": "Daily prices.",
  "type": "Text"
}
```

## references/screen-layout.md

# screen-layout

## Contents

- Section

## Section

Arrange child elements in one, two or three columns with an optional title.

| Name | Type | Required | Meaning |
| --- | --- | --- | --- |
| children | array of string | yes | children; maxItems: 32 |
| columns | 1 or 2 or 3 | no | columns; default: 1 |
| title | string | no | title; minLength: 1; maxLength: 120 |
| tone | "default" / "positive" / "negative" / "warning" / "muted" | no | tone |
| type | "Section" | yes | type |

Example:

```json
{
  "children": [
    "intro"
  ],
  "type": "Section"
}
```

## skill.json

```json
{
  "files": {
    "SKILL.md": "f772126c4c00ebef1d3acdffb15af697aa8d44abe899bbb95e40c50ca62b4bab",
    "application.schema.json": "ee0c79a629776bc56118594125aa15c7d57d466ba00ad1df92a5cfa0d92bdba0",
    "examples/ex-01-daily-movers.json": "555ab54c1c19b5ad9344c589eb3ebe5b9eb152e6b378f9019394cd0d7e960233",
    "references/blocks.md": "2b1307eb3552282bd4b10d29439271980d7d5c4a8543069d2fdea2cd22b5971c",
    "references/data.md": "cb5a7ef9fb5e0c6c6f33f374d7fc6ae794f8a8dd97ca38c5d62b1bb98457481b",
    "references/errors.md": "270c5b9b7adeac635b4add4c6eda9a8933d28829106a645854a1917c65c9f0ca",
    "references/ops-finance.md": "da1c0e1b176502aeff360d5ae057f5e4b4689405b631056281a184232071ba59",
    "references/ops-shaping.md": "280b4ed1f6d49a09438a03950ebf4c99553800ff4313f2bc9aedd15e21a2121c",
    "references/ops-statistics.md": "a07074687c92373197bc6787a82fcfcc1570d1a7ecfeef6f9627a2cb70ab7d9d",
    "references/ops-time-series.md": "81ec1e21a150187dee239a9cf3c5186c1a11270cafb42ca3cbdfa06ec6056655",
    "references/screen-charts.md": "d15284354029bb842077160b28ff21ef0e78c8ca9d7984ef5bb14aa1c3e09ba4",
    "references/screen-controls.md": "3eb087caf1e49be762bf2b68b5347a4093bc98d37a9a41c3fe18ffd24feb892c",
    "references/screen-display.md": "a89150dc99db8eaa1a292c5629f1e6ce61c2f3c2f9ac732f87bf8e690e386f68",
    "references/screen-layout.md": "e5c259a9b329395ef53bfd38889677cbd989f671c9835c9fa2eca7823d3eff35"
  },
  "spec_version": "1.0"
}
```
