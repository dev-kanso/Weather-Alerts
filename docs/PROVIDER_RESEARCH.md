# Provider Research (Stage 0)

Date checked for every source: **2026-12-29** (some pages came from a search-tool copy a few days old).

Evidence labels: **[O]** official page read in full. **[Os]** official page, search excerpt only. **[3P]** third-party source. **[U]** unverified: from general knowledge or inference. Re-check every [3P] and [U] item before relying on it.

## 1. GitHub and GitHub Pages
- Source control: suitable. Free-plan Pages requires a public repository [3P].
- Pages limits: 1 GB site, 100 GB/month soft bandwidth, 10 builds/hour soft, 10-minute deploy timeout [Os]. No server code.
- Not allowed as free hosting for an online business or commercial SaaS; not for sensitive transactions [Os]. A free, non-commercial notice service looks acceptable, but GitHub does not name this case [U].
- **Verdict:** use GitHub for source. Not preferred for hosting.
- Sources: https://github.com/github/docs/blob/main/content/pages/getting-started-with-github-pages/github-pages-limits.md ; https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features

## 2. Cloudflare (Workers, static assets, Pages, Cron, D1)
- Numbers are in COST_AND_LIMITS.md.
- Cloudflare now steers new projects to Workers static assets rather than Pages [3P].
- Cloudflare's terms for a public service, and its data retention terms, were **not reviewed** [U]. Do this before Stage 1 account setup.
- Attribution: none identified [U].
- Sources: https://developers.cloudflare.com/workers/platform/limits/ [Os] ; https://developers.cloudflare.com/d1/platform/pricing/ [Os]

## 3. National Weather Service API
- Open data, free for any purpose; rate limit unpublished, retry usually clears in about 5 s [O].
- User-Agent identifying the application is required (include a contact); NWS says an API key will replace it in future [O].
- Alerts: request no more often than every 30 s; abuse can lead to blocking or a ban [O].
- Forecasts: `/points/{lat},{lon}` gives grid and zones; 12-hour, hourly and raw grid forecasts for 7 days. Grid mapping can change, so re-check periodically [O].
- `/alerts` holds the past seven days [O].
- Reliability: no guarantee of timely internet delivery [O]. No SLA found [U]. NOAA Weather Radio and other push systems are the official timely channels.
- Public use: web information is public domain unless noted, for any lawful purpose. Do not claim it as yours, imply endorsement, or present modified content as official. The NWS name is allowed to identify unaltered content; logo/name use is otherwise restricted. Works consisting mostly of NWS material must say so and that it is not subject to copyright [O].
- CAP messages must not be used to activate the Emergency Alert System [O].
- Backup feed: FEMA IPAWS, which requires an application [O]. Not planned for v1.
- Provider-side log retention: not reviewed [U].
- Sources: https://www.weather.gov/documentation/services-web-api ; https://www.weather.gov/documentation/services-web-alerts ; https://www.weather.gov/disclaimer

## 4. Open-Meteo
- Free API: non-commercial only. "Private or non-profit" sites or apps without subscriptions or ads qualify [Os].
- Limits: under 10,000 calls/day, 5,000/hour, 600/minute, 300,000/month; large requests count as several calls; no uptime guarantee [3P].
- Data CC BY 4.0; credit "Weather data by Open-Meteo.com" with a link [3P].
- They treat advertising, affiliate links, service offers and lead forms as commercial [Os, maintainer discussion].
- **Is this exact service permitted?** A free, public, ad-free notification site appears to fit the written terms. No source names this case. **Get written confirmation before using it.** A later donation button or sponsor needs a re-check.
- Retention: not reviewed [U]. On limit: requests are refused (429) [3P].
- Sources: https://open-meteo.com/en/terms ; https://github.com/open-meteo/open-meteo/discussions/2245

## 5. Alternative forecast providers
### MET Norway (preferred fallback)
- Any-purpose use including commercial [3P]; CC BY 4.0 attribution with license link and note of changes [Os].
- Identifying User-Agent with contact; under 20 requests/s per application; cache and do not repeat early [Os]. Max 4 decimal places; honor Expires [3P].
- Terms are a binding agreement that a responsible person must accept [3P]. No key, no paid tier, no SLA [3P].
- Global forecast to about 9-10 days; outside the Nordics it relies on ECMWF [Os], so expect less local detail in the US [U].
- On excess: throttling or blocking [Os].
- Sources: https://docs.api.met.no/doc/TermsOfService ; https://api.met.no/doc/FAQ

### Pirate Weather (second alternative)
- API key; 10,000 free calls/month; its site says commercial use is included [Os].
- **Conflict:** its plan portal describes the free plan as for personal use. Ask before using.
- Attribution requirement, retention and over-limit behavior: not confirmed [U]. No SLA found [U].
- Sources: https://pirateweather.net/ ; https://pirate-weather.apiable.io/products/weatherdata/plans

## 6. Web Push
- Standard browser Push API with service worker; VAPID keys identify the server. Push services (Google, Mozilla, Apple) charge nothing to senders [U]; their terms and retention were not reviewed [U].
- iOS/iPadOS 16.4+: **only for web apps added to the Home Screen**, with permission requested after a user action [3P citing WebKit]. From iOS 26, added sites open as web apps by default [3P].
- Declarative Web Push (iOS 18.4+) needs no service worker [O-excerpt: https://webkit.org/blog/16535/meet-declarative-web-push/].
- Android Chrome: supported. Chrome can revoke permission from sites with high volume and very low engagement; installed web apps are exempt [Os: https://blog.google/chromium/automatic-notification-permission/]. Android may also group or silence notifications [3P].
- Delivery is not guaranteed: offline devices, battery management, focus modes, revoked permission, expired subscriptions [U].
- No message text retention is planned on our side beyond history; push-service queue time is set by TTL [U].
- Apple overview: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers [Os]

## 7. Email: exclude from v1

*Superseded by EMAIL_PROVIDER_REVIEW.md (Stage 7).*
| Provider | Free limit [3P] | Catch |
|---|---|---|
| Resend | 3,000/month, 100/day, 30-day logs; sending stops at cap | Needs a verified domain you own; otherwise sends only to your own address |
| Brevo | 300/day | Account approval required |
| MailerSend / SMTP2GO / Mailgun | 500/month, 1,000/month, 100/day | Too small or approval/domain rules not checked |
| Cloudflare | Verified addresses only on free | Cannot mail the public |

A domain costs money, so no option was shown to meet the zero-cost rule. Personal mailboxes are not an acceptable substitute. Attribution and public-use clauses were not reviewed because email is excluded.
Sources: https://nitrosend.com/reviews/resend-free-plan ; https://markrelay.com/research/free-transactional-email-api-plans-compared

## 8. SMS: excluded
US application texting over ordinary numbers needs 10DLC registration (about $4-4.50 brand, $15 campaign, $2/month for a sole proprietor) plus number, message and carrier fees [3P]. Verizon's email-to-text gateway is being shut down and T-Mobile's is unreliable [3P]. No sustainable zero-cost option found.
Source: https://emailtocall.com/blog/10dlc-for-personal-alerts/

## 9. Geocoding and alert zones
- **Recommended:** ship Census Gazetteer "Places" and ZCTA internal-point coordinates as static data, then call NWS `/points` once per location for zones.
  - Free, no runtime dependency, no user input sent to a geocoder.
  - ZCTAs approximate ZIP codes and are not identical; some postal city names are not Census places [U]. Offer ZIP as fallback.
  - Public-domain status as a US government work is assumed [U]; confirm and credit the Census Bureau.
  - Source: https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/gaz-record-layouts/gaz24-record-layouts.html [Os] (check for a newer vintage).
- Census Geocoder API: requires a street address, so unsuitable [Os: https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.pdf].
- Public Nominatim: about 1 request/s with a strict usage policy [3P]; not recommended.

## 10. Security and privacy
See SECURITY_PRIVACY_PLAN.md.
