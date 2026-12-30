# Stage 8 privacy review
Not legal advice; no legal compliance is claimed.

## Stored
Push address (encrypted and keyed hash), place, alert choices, token hash, notification history, delivery results (30 days), per-subscriber alert events and change log (30 days after closing), pending test marker, throttle hashes (about 25 h), deletion ledger (random id, 8 days). No name, email, phone or GPS.

## Mismatches found (wording changed, needs owner approval: decision 59)
1. Alert events (decision 43) were not disclosed.
2. Place centre points and zone codes sent to NWS with the operator contact were not disclosed.
3. Throttle retention said up to 24 h; hourly cleanup makes it about 25 h.

## Deletion
Delete removes the subscription; history, events, changes, tests and delivery results cascade (foreign keys, tested locally). Ledger id stays 8 days. Database recovery may keep data up to 7 days (third-party figure). Replacing a record from the same address writes no ledger entry, so a restore could bring both back.

## Open
Operator contact and public name are not chosen. Cloudflare and push-service retention not reviewed. Restore procedure not rehearsed. The draft below needs owner and legal review.

## Draft privacy notice and terms
**What we keep:** your chosen town or ZIP, your alert choices, the address your browser gives us for notifications, and up to 30 days of notifications, delivery results and matching alerts. We do not ask for your name, email, phone number or GPS location. There are no ads or tracking scripts.

**Who else sees something:** our host (Cloudflare) and your browser's notification service see technical data such as your IP address. The National Weather Service receives the centre point and zone codes of places people choose, from our server, without anything that identifies you.

**Deleting:** use Settings. Recovery copies may hold deleted data for up to 7 days, and we keep a random record number for 8 days so a restore does not bring your data back.

**Terms:** the service is free, comes with no promise of availability or delivery, and does not replace Wireless Emergency Alerts, NOAA Weather Radio or local officials. Forecast alerts are estimates and can be wrong. It is not affiliated with the National Weather Service or the Census Bureau.

**Contact:** [owner to choose]
