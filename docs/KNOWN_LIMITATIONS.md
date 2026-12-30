# Known limitations (after Stage 8)
## Blocks launch
- CPU cost over the Workers Free limit (decision 50).
- Never run against real NWS data, real push services or real devices.
- Delivery rate: about 20 minutes to reach 100 subscribers (decision 55).
- No alert to the owner if monitoring stops (R12).

## Behaviour
- A cancelled alert that disappears from NWS gets no cancellation notice.
- No polygon matching: warnings are matched by zone and may reach people outside the warned area.
- A database or unexpected error in one monitor step ends that run before evaluation and sending.
- Forecast thunderstorm and flood triggers and observations are not supported.
- The dashboard refreshes when opened, when the page becomes visible, or on Refresh. An open page does not redraw by itself as data ages.
- Loading results may not be announced by screen readers, and Refresh loses keyboard focus.
- A queued alert can still be fetched shortly after its category is turned off.

## For Stage 9
`web/config.js` ships as sample mode, and `web/places/` must be generated from real Census files. Operator contact is unset.

## Stage 10 update
Open pages now redraw when data ages. Current list of defects and risks: FINAL_AUDIT.md.
