# UX Wireframes (mobile first)

Status: awaiting owner review. One column; on wide screens the same column is centred. All example data is invented. `[ ]` is a control.

## S1 Landing
```
Weather alerts, no weather app needed
Get a notification when weather near
your US town needs attention.

[ Set up alerts ]

• Free. No ads or tracking.
• No account, no GPS.
• Official NWS alerts and forecast
  alerts, clearly labelled.

Adds to, does not replace, official
emergency alerts. Delivery is not
guaranteed.
Privacy and terms
```
## S2 Add to Home Screen (iOS only)
```
One step first
iPhone and iPad only allow alerts from
sites on the Home Screen.
1. Tap the Share button
2. Choose "Add to Home Screen"
3. Open the new icon
[ Back ]
```
## S3 Location (step 1 of 3)
```
Where should we watch?
State   [ Choose        v ]
City    [ Start typing     ]
ZIP (optional) [ _____ ]

Matches:
 ( ) Springfield, IL
[ Continue ]
We never use GPS.
```
## S4 Alert choices (step 2 of 3)
```
What should we tell you about?
[x] Heat
    Forecast high of [100] °F or more
[x] Cold
    Forecast low of  [ 20] °F or less
[x] Heavy rain and flooding
    Rain of          [2.0] in per day
[x] Wind
    Gusts of         [ 45] mph or more
[x] Thunderstorms (official only)
[x] Snow and ice
    Snow [2.0] in   Ice [0.10] in
[x] Tornado, hurricane and other
    official alerts
[ ] Also send advisories and statements
What is official vs forecast? >
[ Reset to defaults ]
[ Continue ]
```
Each forecast line has its own on/off checkbox. Switching off the last category shows an error. Switching off the tornado group shows: "You will not be notified of tornado or hurricane alerts."

## S5 Review and turn on (step 3 of 3)
```
Check your choices
Place:    Springfield, IL      Edit
Alerts:   7 categories         Edit
Send by:  Phone/browser notification

What we store: [text from requirements]
Alerts can be late or never arrive.

[ Turn on alerts ]
```
## S6 Dashboard
```
Springfield, IL
Alerts last checked 2:04 PM
Forecast checked 1:30 PM

ACTIVE OFFICIAL ALERTS
| [Official NWS alert]
| NWS: Flood Warning
| Until 8:00 PM · NWS Lincoln IL
| Details and source >

FORECAST ALERTS
| [Forecast estimate]
| Heat at or above your 100°F limit
| Tomorrow, forecast high 102°F

[ History ]   [ Settings ]
Not a replacement for official alerts.
```
## S7 History
```
< Back      Last 30 days
Today 2:05 PM  [Official] Flood Warning   Sent
Mon 6:00 AM    [Forecast] Heat            Sent
```
## S8 Settings
```
< Back      Settings
Change place             >
Change alert choices     >
Send a test notification >
Privacy and terms        >

[ Unsubscribe and delete my data ]
   -> "Delete everything? Alerts will stop."
      [ Delete ]  [ Keep ]
```
## S9 Privacy and terms
```
What we store · Why · How long
Who else sees technical data
Delete your data (and backup delay)
Service limits · Attribution · Contact
```

## Empty, error and stale states
| State | Condition | Screen text |
|---|---|---|
| Nothing active | Data fresh, no alerts | "No active NWS alerts found for this place as of [time]." |
| Alerts stale | Last success over 5 min old | "Status unknown: check official sources. Alerts last checked [time]." Old alerts stay, marked "may be out of date" |
| Forecast stale | Over 3 h old | "Forecast status unknown. Last checked [time]." |
| Never checked | New place | "First check pending. Status unknown." |
| Provider down | NWS fetch failing | "We can't reach the National Weather Service. Check official sources." |
| Offline | No connection | "You're offline. Status unknown." |
| Service limit hit | Daily limit reached | "Service paused until 00:00 UTC. Alerts are not being sent. Check official sources." |
| Sending paused | Owner pause | "Notifications are paused. Check official sources." |
| Server error | Any failed request | "Something went wrong. Nothing was changed." [Try again] |
| Permission denied | Browser blocks | "Notifications are blocked. Allow them in your browser settings, then try again." |
| Unsupported browser | No push | "This browser can't receive these alerts." |
| Pilot full | 100 active | "The pilot is full. We have not saved your details." |
| No history | Empty | "No notifications in the last 30 days. This does not mean there was no severe weather." |
| Test not seen | Person says no | "Check notification, Focus and battery settings." [Send again] |

The "Service paused" and "offline" messages must be built into the page, since the server may be unable to answer. Show times in the device's local format with the time zone. Judge age using server time, so a wrong device clock does not make old data look fresh.
