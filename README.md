# ha-vega-card

A Home Assistant Lovelace card for vega lite graphs

Examples:

```yaml
type: custom:ha-vega-card
layout:
  height: 400
data:
  - name: actueel
    entity: sensor.zolder_technische_ruimte_zonnepanelen_ac_power
    source: history
    hours: 12
  - name: jeroen
    entity: sensor.emhass_config_solar_forecast_jeroen_nl
    source: attribute
    attribute: pv_power
    transform:
      type: entries
      key: time
  - name: solcast
    entity: sensor.emhass_config_solar_forecast
    source: attribute
    attribute: pv_power
    transform:
      type: entries
      key: time
vega:
  encoding:
    x:
      field: time
      type: temporal
      mark:
        type: line
      scale:
        domainMin:
          expr: datetime(year(now()), month(now()), date(now()))
        domainMax:
          expr: datetime(year(now()), month(now()), date(now())+4)
    "y":
      field: value
      type: quantitative
  layer:
    - data:
        name: actueel
      mark:
        type: line
        clip: true
        color: var(--amber-color)
    - data:
        name: jeroen
      mark:
        type: line
        clip: true
        color: var(--indigo-color)
        interpolate: step-after
    - data:
        name: solcast
      mark:
        type: line
        clip: true
        color: var(--primary-color)
        interpolate: step-after
```
combining historical measurements and multiple forecast datasets with a dynamic time window.
