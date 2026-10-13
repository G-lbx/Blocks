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
