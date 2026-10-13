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
