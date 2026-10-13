# Blocks application specification

## Contents

- [Document](#document)
- [Sections](#sections)
- [Step kinds](#step-kinds)
- [Trigger kinds](#trigger-kinds)
- [Shaping operations](#shaping-operations)
- [Time series operations](#time-series-operations)
- [Statistics operations](#statistics-operations)
- [Finance operations](#finance-operations)
- [Display components](#display-components)
- [Chart components](#chart-components)
- [Control components](#control-components)
- [Layout components](#layout-components)
- [Errors](#errors)

## Document

Specification version: 1.0.

An application has six sections: meta, params, data, compute, triggers and ui. The optional $schema field identifies the export format. Unknown object keys are refused.

application.schema.json publishes the document structure as JSON Schema draft 2020-12. The parameter and property schemas below describe inputs, including fields with defaults. Cross-field refinements, expression and SQL rules, reference checks and runtime limits are also enforced by the platform validator; JSON Schema alone does not express every rule.

The public endpoints are /api/spec for this document, /api/spec/schema, /api/spec/blocks, /api/spec/operations, /api/spec/components and /api/spec/errors. /api/spec/bundle returns all six files together, keyed by filename.

## Sections

### compute

Declare calculation steps whose ids name results available to later steps and the screen.

Example:

```json
[
  {
    "id": "harbor_positive",
    "input": "harbor_prices",
    "kind": "operation",
    "op": "filter",
    "params": {
      "where": "harbor_price > 0"
    }
  }
]
```

### data

Declare required fields and optional windows or parameter filters without embedding data rows.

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

### meta

Name and describe the application and declare its specification version.

Example:

```json
{
  "description": "Review invented daily price changes.",
  "name": "Harbor Prices",
  "spec_version": "1.0"
}
```

### params

Declare settings that controls and calculations can read when the application runs.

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

### triggers

Declare when the application runs, by hand, by schedule or around trading hours.

Example:

```json
[
  {
    "kind": "manual"
  }
]
```

### ui

Declare a flat map of screen elements and the root section whose children form the screen.

Example:

```json
{
  "elements": {
    "harbor_intro": {
      "text": "Invented price overview.",
      "type": "Text"
    },
    "harbor_page": {
      "children": [
        "harbor_intro"
      ],
      "type": "Section"
    }
  },
  "root": "harbor_page"
}
```

## Step kinds

### ai

Ask the configured model about input rows and declare the shape of its response.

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

### code

Run sandboxed JavaScript with declared inputs and output columns, optionally carrying state across successful runs.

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

### expression

Evaluate a one-line formula to produce a single value for later calculations.

Example:

```json
{
  "expr": "2 * 3",
  "id": "harbor_assumption",
  "kind": "expression"
}
```

### operation

Run a named operation with its own parameter shape over an input relation.

Example:

```json
{
  "id": "harbor_positive",
  "input": "harbor_prices",
  "kind": "operation",
  "op": "filter",
  "params": {
    "where": "harbor_price > 0"
  }
}
```

### sql

Run a single allowed SELECT or WITH query over declared input relations.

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

## Trigger kinds

### alert

Run on a schedule and raise a notification only when the result condition holds.

Example:

```json
{
  "condition": "harbor_assumption > 5",
  "cron": "0 16 * * 1-5",
  "kind": "alert",
  "tz": "Asia/Shanghai"
}
```

### manual

Allow a person to run the application with its current settings.

Example:

```json
{
  "kind": "manual"
}
```

### market

Run before or after market opening or closing on actual trading days in the SSE calendar.

Example:

```json
{
  "at": "close",
  "calendar": "SSE",
  "kind": "market",
  "offsetMinutes": 15
}
```

### schedule

Run on a five-field cron schedule in the named time zone.

Example:

```json
{
  "cron": "0 8 * * 1-5",
  "kind": "schedule",
  "tz": "Asia/Shanghai"
}
```

## Shaping operations

### aggregate

Return one row per group with the grouping columns and named summary columns.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

### derive

Keep input columns and append the named calculated columns.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "columns": {
    "harbor_gain": "harbor_price - harbor_cost"
  }
}
```

### filter

Keep matching rows with all input columns unchanged.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "where": "harbor_price > 20"
}
```

### join

Combine matching rows, retaining left columns and non-key right columns, with right relation suffixes and numbered suffixes for name collisions.

Inputs: 2. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "how": "left",
  "on": [
    [
      "harbor_code",
      "harbor_code"
    ]
  ],
  "right": "harbor_sectors"
}
```

### pivot

Return index columns and one summary column per category in the pivot column.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "agg": "mean",
  "index": [
    "harbor_day"
  ],
  "on": "harbor_sector",
  "values": "harbor_price"
}
```

### sort_limit

Sort rows and optionally skip or limit them while retaining all input columns.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "by": [
    {
      "col": "harbor_price",
      "dir": "desc"
    }
  ],
  "limit": 10,
  "offset": 0
}
```

## Time series operations

### adjust_price

Keep input columns and replace selected prices under their original names using cumulative split and dividend adjustment factors.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

### lag_change

Keep input columns and append a named difference, fractional change or logarithmic change from an earlier row.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

### resample

Return grouping columns, the original date column set to each period start, and named summary columns.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

### window

Keep input columns and append a named running or rolling summary over the ordered frame.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

## Statistics operations

### correlate

Return a long table with one row per distinct column pair and columns col_a, col_b, corr and n.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "columns": [
    "harbor_price",
    "harbor_volume"
  ],
  "method": "pearson",
  "min_periods": 5
}
```

### describe

Return a long table with one row per numeric column and columns column, count, mean, std, min, q25, median, q75 and max.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "columns": [
    "harbor_price",
    "harbor_volume"
  ]
}
```

### rank

Keep input columns and append a named rank, dense rank, row number or percentile within each group.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "as": "harbor_rank",
  "by": "harbor_price",
  "direction": "desc",
  "method": "dense",
  "within": [
    "harbor_sector"
  ]
}
```

### regress

Return a long table of fitted intercept and predictor terms with grouping columns plus term, coefficient, r2 and n.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "by": [
    "harbor_sector"
  ],
  "x": [
    "harbor_market",
    "harbor_size"
  ],
  "y": "harbor_return"
}
```

### zscore

Keep input columns and append a named distance from the mean in sample standard deviations, optionally over a full rolling window.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

## Finance operations

### ai

Return model responses as a typed table for the whole input or individual rows using the declared text, enum or object output shape.

Inputs: 1. Output: table.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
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
```

### factor

Return one row per security on its latest eligible day with ts_code, trade_date and a column named after the chosen market factor.

Inputs: 1. Output: table.

The supported factor list, meanings and required columns are published in operations.json under factor.supported.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "as_of": "2026-01-30",
  "factor": "momentum_20d",
  "universe": "harbor_universe"
}
```

Supported factors (ts_code and trade_date are required for every factor):

| Factor | Meaning | Additional columns |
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

### irr

Return one annual break-even rate as a scalar value, read from the single irr column.

Inputs: 1. Output: scalar.

Parameters:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

Example parameters:

```json
{
  "amount_col": "harbor_payment",
  "date_col": "harbor_day",
  "guess": 0.1,
  "max_iter": 100
}
```

## Display components

### Callout

Show a note with an optional title and semantic tone.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### List

Show result rows as items with titles and optional bodies, links, tones and groups.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### Metric

Show one formatted result value with an optional change and unit.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### Table

Show result rows in named, formatted columns with pagination.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### Text

Show prose as a heading, body or caption.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

## Chart components

### Chart

Plot daily results as a line, bar, candlestick or heatmap chart.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

## Control components

### DateRangeInput

Edit the two named parameters that define a date range.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### NumberInput

Edit a named numeric parameter.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### RunButton

Run the application with its current settings.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
```

### SelectInput

Choose among the declared options of a named text parameter.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

### TextInput

Edit a named text parameter or list of text values.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

## Layout components

### Section

Arrange child elements in one, two or three columns with an optional title.

Properties:

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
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
}
```

## Errors

Codes beginning with E_ block validation; codes beginning with W_ are warnings.

### E_BAD_CRON

A schedule is not a valid five-field cron expression.

### E_BAD_EXPRESSION

A formula could not be understood.

### E_BAD_SQL

A SQL step is not a single SELECT or WITH, or uses something not allowed.

### E_CYCLE

Two or more steps depend on each other, so no order can run them.

### E_ELEMENT_CYCLE

Sections contain each other in a loop.

### E_LIMIT_AI_STEPS

More than four AI steps in one application.

### E_LIMIT_CODE_STEPS

More than one custom-code step in one application.

### E_LIMIT_ELEMENTS

Too many screen elements.

### E_LIMIT_NESTING

Sections are nested too deeply.

### E_LIMIT_STEPS

Too many calculation steps.

### E_NO_TRIGGER

An application needs at least one trigger.

### E_PARSE_EMPTY

The file is empty.

### E_PARSE_JSON

The file is not valid JSON.

### E_PARSE_NOT_OBJECT

The top level of an application must be a JSON object.

### E_REF_DUPLICATE_NAME

Two things claim the same name. Data keys and step ids share one namespace.

### E_REF_UNKNOWN_ELEMENT

A section lists a child element that does not exist.

### E_REF_UNKNOWN_PARAM

Something names a parameter that was never declared.

### E_REF_UNKNOWN_RELATION

A step reads a table that no data requirement or earlier step produces.

### E_REF_UNKNOWN_ROOT

The screen names a root element that does not exist.

### E_SCHEMA_CUSTOM

A value broke a rule specific to this field.

### E_SCHEMA_ENUM

A value is not one of the allowed choices.

### E_SCHEMA_PATTERN

A value does not match the required form.

### E_SCHEMA_RANGE

A number or a length is outside the allowed range.

### E_SCHEMA_REQUIRED

A required field is missing.

### E_SCHEMA_SPEC_VERSION

The specification version is missing or unsupported.

### E_SCHEMA_TYPE

A value is the wrong type.

### E_SCHEMA_UNION

A value does not match any allowed shape.

### E_SCHEMA_UNKNOWN_KEY

A key is not part of the specification. Usually a typo.

### E_SELF_REFERENCE

A step reads its own output.

### W_CODE_COULD_BE_OPERATION

A custom-code step does something a named operation already does.

### W_DEAD_CONTROL

A parameter has a control on screen but nothing in the calculation reads it, so the control does nothing.

### W_NO_MANUAL_TRIGGER

The application cannot be run by hand.

### W_ORPHAN_ELEMENT

An element is declared but nothing on the screen shows it.

### W_SHORT_HISTORY

The data does not go back as far as this application asks for.

### W_SQL_COULD_BE_OPERATION

A SQL step does something a named operation already does.

### W_SURROUNDING_TEXT

The application was wrapped in a code fence or surrounded by prose. It was read anyway.

### W_UNKNOWN_ICON

The icon name is not one we ship. A default will be used.

### W_UNUSED_DATA

A data requirement is declared but no step reads it.

### W_UNUSED_PARAM

A parameter is declared but nothing uses it.

### W_UNUSED_STEP

A step produces a table that nothing reads.
