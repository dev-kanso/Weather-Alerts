# Acceptance Criteria

Status: awaiting owner review. **None of these has been tested; no code exists.** "Mock" data or a test push service may be used before live activation.

## 1. By journey
| ID | Given / when | Then |
|---|---|---|
| **Visit** | | |
| V1 | Landing page is loaded | Purpose, US-only scope, limits statement and privacy link are shown; no data stored; no third-party requests |
| V2 | Browser has no push support | Explanation shown; registration unavailable |
| V3 | iOS Safari, not on Home Screen | S2 appears before any data entry |
| **Location** | | |
| L1 | Valid state and city chosen | Matched place is shown for confirmation |
| L2 | Valid ZIP only (including a leading zero) | Matching place is found |
| L3 | Unknown ZIP, wrong-state ZIP, or unlisted city | Specific error from the requirements; cannot continue |
| L4 | API receives an unknown place ID or raw coordinates | Rejected |
| **Channels and alert choices** | | |
| C1 | S5 is shown | Push is the only channel; no email or SMS fields |
| A1 | New setup | Defaults match the requirements table; advisories off |
| A2 | Value outside a range, or non-numeric | Field error; not saved |
| A3 | All categories off | Cannot continue |
| A4 | Forecast value equal to a threshold | Triggers (heat "at or above", cold "at or below") |
| A5 | Category off, matching event | No notification; an official alert still shows on S6 |
| A6 | Unrecognised official event name | Handled under "other official alerts" |
| **Confirm** | | |
| S1 | Before "Turn on alerts" | No subscription data has been sent; no permission prompt |
| S2 | Permission denied | Nothing saved; guidance shown |
| S3 | Test message fetched by device | Record becomes active |
| S4 | Never activated | Record deleted within 24 h plus one cleanup run |
| S5 | 100 active subscribers | New activation refused with "pilot full" |
| **Receive** | | |
| R1 | New official alert matches | One notification, NWS wording, "Official NWS alert", link to source |
| R2 | Same event processed again, or routine re-issue | No new notification |
| R3 | Upgrade | One new notification |
| R4 | Cancellation of a notified event | One cancellation notice |
| R5 | Forecast crosses a threshold | One notification labelled "Forecast estimate"; never says Warning, Watch or Advisory |
| R6 | Same category and date again | No second notification |
| R7 | Alert expired before sending | Not sent |
| R8 | Content fetch fails after push | Generic fallback notification |
| R9 | Alert already active at signup | Shown on S6, not pushed |
| R10 | Send returns 404 or 410 | Subscription deleted |
| **Dashboard, stale and failure** | | |
| D1 | Data fresh, no alerts | "No active NWS alerts found" with check time |
| D2 | Alerts over 5 min or forecast over 3 h old | "Status unknown"; never a no-alerts message |
| D3 | Provider fetch fails or is partial | Existing alerts kept |
| D4 | Offline or API unavailable | Status unknown; cached data never shown as current |
| **History** | | |
| H1 | Notifications exist | Newest first with type, time and "Sent" |
| H2 | Item older than 30 days | Removed |
| H3 | Request without a valid token | No data returned; one user cannot read another's |
| **Change settings** | | |
| T1 | Alert choices saved | Used from the next run |
| T2 | Place changed | New place used; history kept |
| T3 | Save fails | Old settings remain; error shown |
| **Unsubscribe / delete** | | |
| X1 | Delete confirmed | Subscription, rules, token hash and history gone from the live database; local data cleared; unused location removed |
| X2 | Old token used after deletion | Rejected |
| X3 | Delete request fails | Person is told it did not happen |
| X4 | After database restore (procedure) | Deletions re-applied before sending resumes |

## 2. Release quality
| ID | Criterion |
|---|---|
| Q1 | Keyboard-only and one screen reader can complete setup and deletion |
| Q2 | WCAG 2.2 AA contrast; usable at 320 px and 200% zoom |
| Q3 | Page weight within the targets in the requirements (measured) |
| Q4 | No ads, analytics, third-party scripts or fonts |
| Q5 | No secrets in the repository or frontend; push endpoints never logged |
| Q6 | Monitoring passes the CPU, send and subrequest tests (R1-R4) under a simulated large event |
| Q7 | With 100 test subscribers and one event, all sends are attempted within 5 minutes of detection **(P)** |
| Q8 | Owner can pause all sending |
| Q9 | End-to-end push tested on Android Chrome, iOS Home Screen app and one desktop browser |

**Successful first release:** all of sections 1 and 2 pass; provider and service terms are reviewed; privacy text is reviewed; the owner approves deployment and live notifications. A person can then set up one place, receive a clearly labelled alert, and delete their data, at $0. Delivery time to the device is not promised.

## 3. Explicitly deferred
Email, SMS, multiple places, places outside the 50 states and DC, GPS, accounts and sign-in, device syncing, quiet hours, heat-index or wind-chill thresholds, forecast thunderstorm or flood triggers, radar, maps, forecast display, second weather provider (MET Norway, IPAWS), native apps, custom domain, translations, donations, analytics, growth past 100 subscribers.
