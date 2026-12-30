# Threshold defaults
All values are **Proposed**; none is approved or an NWS criterion. Days are local calendar days, today and tomorrow. Equal to the limit triggers.

| Metric | Default | Direction | Window | Proposed "high" band | Smallest recorded change |
|---|---|---|---|---|---|
| maxT | 100 °F | at or above | daily high | limit + 10 °F | 3 °F |
| minT | 20 °F | at or below | overnight low, morning it ends (decision 39) | limit - 10 °F | 3 °F |
| gust | 45 mph | at or above | daily peak | limit + 13 mph | 5 mph |
| rainIn | 2.0 in | at or above | daily total | 2 × limit | 0.5 in |
| snowIn | 2.0 in | at or above | daily total | 2 × limit | 1 in |
| iceIn | 0.10 in | at or above | daily total | 2 × limit | 0.05 in |

For today, rain, snow, ice and gust events hold their highest value (see EVENT_LIFECYCLE.md).

"Smallest recorded change" is measured from the last recorded value.
