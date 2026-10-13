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
