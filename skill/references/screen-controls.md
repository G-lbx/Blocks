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
