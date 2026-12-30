# Product Requirements (Stage 1)

Date: 2026-12-30. Status: **awaiting owner review.** Basis: project brief and the *proposed* Stage 0 architecture (working basis for planning; not approved). Items marked **(P)** are new proposals, listed in DECISIONS.md. Open risks are in section 11.

Related: USER_FLOWS.md, UX_WIREFRAMES.md, ACCEPTANCE_CRITERIA.md.

## 1. First release
A free, ad-free, US website. A person picks one place, chooses weather alerts, and receives them by Web Push. No account, name, email or phone number.

**In:** one location; Web Push; official NWS alerts; forecast threshold alerts; dashboard; 30-day history; change settings; unsubscribe and delete; privacy and terms page; pilot cap of 100 subscribers.

**Deferred:** see ACCEPTANCE_CRITERIA.md, section 3.

## 2. Supported users and devices
- US 50 states and DC **(P)**. Territories are deferred until coverage and time zones are checked.
- Browsers with Web Push. On iPhone/iPad (16.4+) the site must first be added to the Home Screen.
- No push support: the person can read the landing and privacy pages but cannot register **(P)**. No data is collected from them.

## 3. Screens
| ID | Screen | Must show or do |
|---|---|---|
| S1 | Landing | What it does, US only, free, limits of the service, "Set up alerts", privacy link |
| S2 | Add to Home Screen | iOS only, before any data entry. Steps and why |
| S3 | Location | State, city, optional ZIP; confirm the matched place |
| S4 | Alert choices | Categories, thresholds, advisories switch, defaults pre-filled |
| S5 | Review and turn on | Summary, channel (push only), data notice, button that triggers the permission prompt, test notification |
| S6 | Dashboard | Place, data freshness, active official alerts, forecast triggers, links to history and settings |
| S7 | History | Notifications from the last 30 days, newest first |
| S8 | Settings | Change place, change alerts, send test notification, unsubscribe and delete |
| S9 | Privacy and terms | Plain-language notices, attribution, contact |

- S6 lists **all** active official alerts for the place, including categories with notifications off **(P)**, so switching off a notification never hides a warning.
- Only the service's own scripts load. No analytics, ads, third-party fonts or CAPTCHA.

## 4. Fields and validation
| Field | Rule | Error text |
|---|---|---|
| State | Required unless ZIP given. List of 50 states and DC | "Choose a state." |
| City | Required unless ZIP given. 2-60 characters. Must be chosen from matches in the place list | "Choose a place from the list, or enter a ZIP code." |
| ZIP | Optional. Exactly 5 digits (kept as text, leading zeros preserved). Must be in the list; if a state is chosen, must match it | "Enter a 5-digit ZIP code." / "We can't find that ZIP code. Try city and state." / "That ZIP code is not in the chosen state." |
| Temperature thresholds | Whole °F. Heat 80 to 130. Cold -60 to 50 | "Enter a whole number from X to Y." |
| Wind gust | Whole mph, 25 to 100 | same |
| Rain per day | 0.5 to 10.0 in, step 0.1 | "Enter an amount from 0.5 to 10 inches." |
| Snow per day | 0.5 to 36.0 in, step 0.5 | "Enter an amount from 0.5 to 36 inches." |
| Ice per day | 0.01 to 2.00 in, step 0.01 | "Enter an amount from 0.01 to 2 inches." |

A valid ZIP takes priority over the city **(P)**. The server repeats all checks and accepts only place IDs, never free-form coordinates.

## 5. Alert choices and defaults
All defaults are **(P)** product choices, not NWS criteria.

| Category | Official alerts (examples) | Forecast trigger and default | Default |
|---|---|---|---|
| Heat | Extreme Heat Warning/Watch, Heat Advisory | Daily high at or above 100°F | On |
| Cold | Extreme Cold Warning/Watch, Cold Weather Advisory, Freeze, Frost | Daily low at or below 20°F | On |
| Heavy rain and flooding | Flood and Flash Flood Watch/Warning, flood advisories | Rain at or above 2.0 in per day | On |
| Wind | High Wind Warning/Watch, Wind Advisory | Gust at or above 45 mph | On |
| Thunderstorms | Severe Thunderstorm Warning/Watch | None | On |
| Snow and ice | Winter Storm, Blizzard, Ice Storm, Winter Weather Advisory | Snow at or above 2.0 in, or ice at or above 0.10 in, per day | On |
| Tornado, hurricane and other official alerts | Every official event not listed above | None | On |

- Each category has one on/off switch. Official and forecast alerts for that category follow it. Each forecast trigger can also be switched off on its own.
- Official warnings and watches are sent for switched-on categories. "Also send advisories and statements" is **off** by default, to limit noise.
- An event name the software does not recognise goes to the last category. It is never dropped.
- At least one category must be on.
- Changing a threshold: edit the number, then Save. "Reset to defaults" is available.
- Temperature rules use forecast air temperature, not heat index or wind chill **(P)**.
- Forecast rules look at today and tomorrow in the place's local time **(P)**. A day is the local calendar day; an amount period that crosses midnight counts on the day it starts. Totals are sums of NWS grid periods and must not be shown as more precise than that.

The event names must be checked against the current NWS list in Stage 5.

## 6. Official versus forecast
| | Official alert | Forecast alert |
|---|---|---|
| Badge | "Official NWS alert" | "Forecast estimate" |
| Title | "NWS: Flood Warning" (NWS wording unchanged) | "Forecast: heat at or above your 100°F limit" |
| Body | Issuing office, times, text, link to source | Value, date, place, "From NWS forecast data issued [time]. Not an official warning." |

The difference is given in words, not colour alone. Forecast alerts never use "Warning", "Watch" or "Advisory".

Explanation shown on S1 and S4:
> **Official alerts** are issued by the National Weather Service. We pass them on in its words. **Forecast alerts** are our own check of NWS forecast numbers against your limits. They are predictions and can be wrong.

## 7. Notification behaviour
- Official: one per new or upgraded event; one cancellation notice if the person was notified of the original. No notice for routine re-issues or expiry.
- Forecast: at most one per category per forecast date **(P)**. A later, worse forecast for the same date updates the dashboard only. The architecture's re-arm margin is therefore not needed for same-date repeats; confirm in Stage 5.
- Alerts already active at signup appear on the dashboard but are not pushed **(P)**.
- Most severe are sent first. Expired alerts are not sent.
- The push has no content. The device fetches the text. If that fails, it shows: "Weather update for your area. Open the app and check official sources."
- History records "Sent", meaning handed to the push service. It never says "Delivered".

## 8. Accessibility and low bandwidth (targets, not yet measured)
- WCAG 2.2 AA: keyboard operable, visible focus, labelled fields, errors linked to fields and announced, contrast at least 4.5:1 for text, no meaning by colour alone, works at 200% zoom and 320 px width.
- Targets at least 44x44 px. No animation needed to use the site.
- Initial page at most 100 KB compressed, excluding the state place file; each state file at most 100 KB compressed **(P)**. Place files load only after a state or ZIP is entered.
- System fonts, no images needed for content, no polling while the page is closed.

## 9. Privacy and consent
Consent points:
1. **S5, before anything is saved.** Text: "To send alerts we store: your chosen place, your alert choices, a code your browser gives us for sending notifications, and 30 days of notification history. No name, email, phone or GPS. Cloudflare and your browser's notification service see technical data such as IP address." With a link to S9. No pre-ticked boxes. Pressing "Turn on alerts" is the consent.
2. **Browser permission prompt**, only after that press.
3. **S8 delete**, with a confirmation step.

Choices made on S3 and S4 stay on the device until step 1, apart from loading place files (the server sees which state file is requested).

Storage and retention follow SECURITY_PRIVACY_PLAN.md. The management token is kept in IndexedDB, because a service worker must read it to fetch alert text. Unactivated records are deleted after 24 hours. Deleted data may remain in database recovery history for up to 7 days [3P], and the notice says so.

**Unsubscribe and delete are one action (P):** it stops notifications and removes stored data. This matches the retention rule "until unsubscribe" and avoids keeping dormant records.

**Quiet hours are deferred (P).** SECURITY_PRIVACY_PLAN.md lists them as stored data, but the brief does not ask for them. They are not collected in v1.

## 10. Standard wording
| Use | Text |
|---|---|
| Limits | "This service adds to, and does not replace, Wireless Emergency Alerts, NOAA Weather Radio or local officials. Notifications can be late or never arrive." |
| Attribution | "Weather data: National Weather Service. Place data: U.S. Census Bureau. Not affiliated with or endorsed by either." |
| Freshness | "Alerts last checked [time]." |
| Never use | "guaranteed", "instant", "real-time", "you're safe", "all clear", "no battery use" |

The Census credit and the public-domain status of its data still need confirming.

## 11. Open risks (not verified)
| ID | Risk | Effect | When to resolve |
|---|---|---|---|
| R1 | 10 ms CPU limit per request and cron run | Design may not be viable | Before Stage 3 (go/no-go) |
| R2 | Gust, rain, snow and ice amounts appear to need the NWS raw grid data, not the hourly forecast (NWS documents the raw grid feed; the missing hourly fields rest on a third-party report). Larger responses would add to R1 | Four forecast triggers may need redesign or removal | With the R1 test |
| R3 | Send throughput with payload-less push; slow delivery as numbers grow | Late warnings | R1 test and load test |
| R4 | Zone filtering for many zones in one request | More subrequests | With the R1 test |
| R5 | Cloudflare and push-service terms and retention not reviewed | May not permit this use | Before account setup |
| R6 | Facts marked [3P]/[U] in Stage 0, including free-tier limits | Plans may be wrong | Before account setup |
| R7 | iOS Home Screen flow, storage separation from Safari, and push behaviour not tested on a device | Setup may fail on iPhone | Stage 6 |
| R8 | Browsers may limit push without a visible notification, or revoke permission for noisy sites | Lost delivery | Stage 6 |
| R9 | City/ZIP centre points differ from a person's position; ZCTAs are not exact ZIP codes | Missed or extra alerts | Disclose; test in Stage 3 |
| R10 | Census data licensing and vintage unconfirmed | Attribution or data change | Stage 3 |
| R11 | Privacy-law duties, including any age rules, not researched | Legal exposure | Before public launch |
| R12 | Proposed GitHub Actions outage check not verified | Silent monitor failure | Stage 4 |
| R13 | NWS says an API key will later replace User-Agent identification | Integration change | Stage 10 |
