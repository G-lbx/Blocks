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
