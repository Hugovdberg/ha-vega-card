# ha-vega-lite-card
A Home Assistant Lovelace card for vega lite graphs

## Usage

Build with `npm install && npm run build`, add `dist/ha-vega-card.js` as a dashboard resource (JavaScript module), then:

```yaml
type: custom:ha-vega-card
title: Electricity price
data:
  - name: history
    source: history        # state | attribute | history | statistics
    entity: sensor.electricity_price
    hours: 24
  - name: forecast
    source: attribute
    entity: sensor.electricity_price
    attribute: forecast
vega:
  data: { name: history }
  mark: line
  encoding:
    x: { field: time, type: temporal }
    y: { field: value, type: quantitative }
```

Every source is converted to uniform rows `{series, time, value}` and exposed to Vega-Lite as a named dataset
(`data: {name: <name>}`). `history` accepts `hours` (and optional `attribute`); `statistics` accepts `hours`,
`period` (`5minute|hour|day|week|month`) and `stat` (`mean|min|max|sum|state|change`). Attribute lists of objects
need a time key (`time`, `datetime`, `start`, …) and a value key (`value`, `price`, …); other keys are preserved.
