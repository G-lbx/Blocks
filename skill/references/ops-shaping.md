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
