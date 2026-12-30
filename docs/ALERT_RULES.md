# Alert rules (Stage 5A)
Code: `backend/src/alerts/rules.js`, `lifecycle.js`, `engine.js`. No notification is sent in this stage.

## Sources
| `record.source` | Label | Meaning |
|---|---|---|
| `nws_official` | Official NWS alert | NWS wording; `messageId` points to the full text, `sourceUrl` to NWS |
| `app_forecast` | Forecast estimate | Our limit check on NWS forecast numbers |
| `app_observation` | Observed value | Evaluator supports it; **no observation provider exists** (decision 36) |

## Categories
| Category | Official (matched by words in the event name) | Forecast trigger |
|---|---|---|
| heat / cold | Heat / Cold, Freeze, Frost, Wind Chill | daily high / low |
| rain | Flood, Hydrologic | rain total only |
| wind | Wind, Gale | gust |
| storm | Thunderstorm | **unsupported** |
| snow | Snow, Winter, Blizzard, Ice Storm, Freezing Rain, Sleet, Freezing Fog, Squall | snow total, ice accumulation |
| other | Tornado, hurricane, tropical, tsunami, fire, anything unmatched | none |

Forecast flooding, thunderstorms, heat index and wind chill are **unsupported**. Names are **not yet checked against the current NWS list**.

## Severity
- Official: kind from the name (warning, watch, advisory, statement, outlook, other). NWS severity is kept unchanged and orders levels within a kind.
- Forecast: `standard` at the user's limit; `high` at the proposed band (THRESHOLD_DEFAULTS.md).

## Eligibility (per subscriber)
Category on; advisories, statements and outlooks also need the advisories switch. Forecast triggers also need their own switch. Official events are tracked even when not eligible (`notify = 0`); forecast events are created only for switched-on triggers. Alerts issued before activation are not eligible when first seen.

Each record carries `reason`, saying why it exists.
