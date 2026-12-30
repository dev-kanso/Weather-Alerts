# User Flows

Status: awaiting owner review. Screen IDs are in PRODUCT_REQUIREMENTS.md.

## Setup (visit to confirmed subscription)
```mermaid
flowchart TD
  A[S1 Landing] --> B{Push supported?}
  B -->|No| X[Explain; no registration]
  B -->|iOS, not on Home Screen| C[S2 Add to Home Screen]
  C --> C2[Open from the new icon] --> A
  B -->|Yes| D[S3 Location]
  D --> E[S4 Alert choices]
  E --> F[S5 Review and data notice]
  F -->|Turn on alerts| G{Permission}
  G -->|Denied or dismissed| H[Nothing saved. Show how to allow and retry]
  G -->|Allowed| I[Server saves inactive record and sends test push]
  I -->|Device fetches test message| J[Active: S6 Dashboard]
  I -->|No fetch in about 60 s| K[Retry. Record deleted after 24 h]
```
- **Visit:** no data is stored.
- **Register location:** state and city, or ZIP; the person confirms the matched place.
- **Choose channels:** v1 has one channel, shown on S5. There is no empty choice screen.
- **Configure alerts:** defaults are pre-filled; "Continue" accepts them.
- **Confirm:** activation is automatic when the device fetches the test message. The person is asked "Did you see it?"; "No" shows troubleshooting.
- A full pilot (100 active) is reported when S3 opens, and checked again on save.

## Receive an alert
```mermaid
flowchart LR
  M[Monitor finds match] --> P[Content-free push] --> S[Device fetches text with token]
  S -->|OK| N[Show labelled notification] -->|tap| D[S6, alert open]
  S -->|fails| F[Show generic message] -->|tap| D
```
Opening an expired or cancelled alert shows its status, with the time.

## View history
S6 → "History" → S7 → select an item → its stored text, type, place, time sent and source link.

## Change settings
- **Alerts:** S8 → Alert choices → Save → "Saved". Applies from the next monitoring run.
- **Place:** S8 → Change place → S3 → confirm → Save. Forecast state resets; history stays; alerts already active for the new place are not pushed.
- A failed save keeps the old settings and says so.

## Unsubscribe / delete account
There are no accounts, so "delete account" means deleting this device's subscription.

S8 → "Unsubscribe and delete my data" → confirm → server deletes subscription, rules, token hash and history (and the location if unused) → browser unsubscribes and clears local data → "Deleted" → S1.

If the request fails, nothing is cleared locally and the person is told alerts may continue.

## Recovery
| Situation | What happens |
|---|---|
| Permission removed in browser | On next open: "Notifications are off", with steps. The server removes the record when a send fails |
| Browser data cleared | Token is lost. Person sets up again; the same push endpoint replaces the old record. If the endpoint changed, the old record goes when sends fail |
| Push endpoint changed | On open (or browser change event), the app updates it using the token |
| Server no longer knows the token | Clear local data, "Set up again" |
| Token lost and person wants deletion | Turning off the browser permission leads to removal at the next failed send. It may take until an alert is due. The privacy notice says this |
