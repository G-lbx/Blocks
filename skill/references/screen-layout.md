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
