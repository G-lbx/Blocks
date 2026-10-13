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
